import {
  conversationRecordSchema,
  conversationTurnSchema,
  answerVersionSchema,
  type ConversationRecord,
  type ConversationTurn,
  type AnswerVersion,
} from '@wild-force/contracts/history';
import {
  HistoryRepositoryError,
  type ConversationHistoryRepository,
  type AnswerVersionReservationRepository,
  type HistoryRepositories,
  type HistoryRepositoryOperation,
} from './repository';

export type PostgresHistoryQueryResult = { rows: Array<Record<string, unknown>> };

export type PostgresHistoryClient = {
  query(sql: string, values?: readonly unknown[]): Promise<PostgresHistoryQueryResult>;
  release(): void;
};

export type PostgresHistoryPool = {
  query(sql: string, values?: readonly unknown[]): Promise<PostgresHistoryQueryResult>;
  connect(): Promise<PostgresHistoryClient>;
};

export class PostgresHistoryRepositoryError extends HistoryRepositoryError {
  constructor(
    code: ConstructorParameters<typeof HistoryRepositoryError>[0],
    operation: HistoryRepositoryOperation,
    message: string,
    options?: { cause?: unknown },
  ) {
    super(code, operation, message);
    if (options?.cause) this.cause = options.cause;
    this.name = 'PostgresHistoryRepositoryError';
  }
}

const LOCK_SQL = 'SELECT pg_advisory_xact_lock(hashtextextended($1, 0));';
const CONVERSATION_SELECT_SQL = `
SELECT "conversation_id", "account_id", "title", "status", "created_at", "updated_at", "deleted_at"
FROM "history_conversations"
WHERE "conversation_id" = $1;`;
const CONVERSATION_SELECT_FOR_ACCOUNT_SQL = `
SELECT "conversation_id", "account_id", "title", "status", "created_at", "updated_at", "deleted_at"
FROM "history_conversations"
WHERE "conversation_id" = $1 AND "account_id" = $2 AND "status" = 'active';`;
const CONVERSATION_SELECT_LOCKED_SQL = `
SELECT "conversation_id", "account_id", "title", "status", "created_at", "updated_at", "deleted_at"
FROM "history_conversations"
WHERE "conversation_id" = $1
FOR UPDATE;`;
const CONVERSATION_SELECT_LOCKED_FOR_ACCOUNT_SQL = `
SELECT "conversation_id", "account_id", "title", "status", "created_at", "updated_at", "deleted_at"
FROM "history_conversations"
WHERE "conversation_id" = $1 AND "account_id" = $2 AND "status" = 'active'
FOR UPDATE;`;
const TURNS_SELECT_SQL = `
SELECT "turn_id", "question", "selected_answer_version_id", "created_at", "ordinal"
FROM "history_turns"
WHERE "conversation_id" = $1
ORDER BY "ordinal" ASC;`;
const VERSIONS_SELECT_SQL = `
SELECT "turn_id", "answer_version_id", "ordinal", "answer", "citations", "outcome", "metadata", "created_at"
FROM "history_answer_versions"
WHERE "conversation_id" = $1
ORDER BY "turn_id" ASC, "ordinal" ASC;`;

function isNonBlank(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.trim() === value;
}

function assertPool(value: unknown): asserts value is PostgresHistoryPool {
  if (
    !value ||
    typeof value !== 'object' ||
    !('query' in value) ||
    typeof value.query !== 'function' ||
    !('connect' in value) ||
    typeof value.connect !== 'function'
  ) {
    throw new PostgresHistoryRepositoryError('invalid-record', 'run-transaction', 'pool is invalid');
  }
}

function assertClient(value: unknown): asserts value is PostgresHistoryClient {
  if (
    !value ||
    typeof value !== 'object' ||
    !('query' in value) ||
    typeof value.query !== 'function' ||
    !('release' in value) ||
    typeof value.release !== 'function'
  ) {
    throw new PostgresHistoryRepositoryError('transaction-failed', 'run-transaction', 'postgres client is invalid');
  }
}

function normalizeTimestamp(value: unknown, field: string): string {
  const date = value instanceof Date ? value : typeof value === 'string' ? new Date(value) : null;
  if (!date || !Number.isFinite(date.getTime())) {
    throw new PostgresHistoryRepositoryError('invalid-record', 'find-conversation', `${field} is invalid`);
  }
  return date.toISOString();
}

function parseJson(value: unknown, field: string): unknown {
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value) as unknown;
  } catch (cause) {
    throw new PostgresHistoryRepositoryError('invalid-record', 'find-conversation', `${field} is invalid`, { cause });
  }
}

function mapVersionRow(row: Record<string, unknown>): AnswerVersion {
  const candidate = {
    answerVersionId: row.answer_version_id,
    ordinal: row.ordinal,
    answer: row.answer,
    citations: parseJson(row.citations, 'citations'),
    outcome: row.outcome,
    ...(row.metadata === null || row.metadata === undefined ? {} : { metadata: parseJson(row.metadata, 'metadata') }),
    createdAt: normalizeTimestamp(row.created_at, 'created_at'),
  };
  const parsed = answerVersionSchema.safeParse(candidate);
  if (!parsed.success) {
    throw new PostgresHistoryRepositoryError('invalid-record', 'find-conversation', 'history answer version row is invalid');
  }
  return parsed.data;
}

function mapTurnRow(row: Record<string, unknown>, versions: readonly AnswerVersion[]): ConversationTurn {
  const parsed = conversationTurnSchema.safeParse({
    turnId: row.turn_id,
    question: row.question,
    answerVersions: versions,
    selectedAnswerVersionId: row.selected_answer_version_id,
    createdAt: normalizeTimestamp(row.created_at, 'created_at'),
  });
  if (!parsed.success) {
    throw new PostgresHistoryRepositoryError('invalid-record', 'find-conversation', 'history turn row is invalid');
  }
  return parsed.data;
}

function mapConversationRow(
  row: Record<string, unknown>,
  turns: readonly ConversationTurn[],
): ConversationRecord {
  const candidate = {
    conversationId: row.conversation_id,
    accountId: row.account_id,
    title: row.title,
    status: row.status,
    createdAt: normalizeTimestamp(row.created_at, 'created_at'),
    updatedAt: normalizeTimestamp(row.updated_at, 'updated_at'),
    deletedAt: row.deleted_at === null || row.deleted_at === undefined
      ? null
      : normalizeTimestamp(row.deleted_at, 'deleted_at'),
    turns,
  };
  const parsed = conversationRecordSchema.safeParse(candidate);
  if (!parsed.success) {
    throw new PostgresHistoryRepositoryError('invalid-record', 'find-conversation', 'history conversation row is invalid');
  }
  return parsed.data;
}

function validateConversationId(value: string, operation: HistoryRepositoryOperation): void {
  if (!isNonBlank(value) || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(value)) {
    throw new PostgresHistoryRepositoryError('invalid-record', operation, 'conversation id is invalid');
  }
}

function validateAccountId(value: string, operation: HistoryRepositoryOperation): void {
  if (!isNonBlank(value) || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(value)) {
    throw new PostgresHistoryRepositoryError('invalid-record', operation, 'account id is invalid');
  }
}

function mapDatabaseError(operation: HistoryRepositoryOperation, error: unknown): PostgresHistoryRepositoryError {
  if (error instanceof PostgresHistoryRepositoryError) return error;
  if (error instanceof HistoryRepositoryError) {
    return new PostgresHistoryRepositoryError(error.code, error.operation, error.message, { cause: error });
  }
  const databaseCode = typeof error === 'object' && error !== null && 'code' in error
    ? (error as { code?: unknown }).code
    : undefined;
  if (databaseCode === '23505') {
    return new PostgresHistoryRepositoryError(
      operation === 'create-conversation' ? 'conversation-exists' : 'turn-exists',
      operation,
      operation === 'create-conversation' ? 'conversation already exists' : 'conversation turn already exists',
      { cause: error },
    );
  }
  return new PostgresHistoryRepositoryError('transaction-failed', operation, 'postgres history operation failed', { cause: error });
}

function validateRecord(record: ConversationRecord): void {
  const parsed = conversationRecordSchema.safeParse(record);
  if (!parsed.success) {
    throw new PostgresHistoryRepositoryError('invalid-record', 'create-conversation', 'conversation record is invalid');
  }
}

function validateTurn(turn: ConversationTurn): void {
  const parsed = conversationTurnSchema.safeParse(turn);
  if (!parsed.success) {
    throw new PostgresHistoryRepositoryError('invalid-record', 'append-turn', 'conversation turn is invalid');
  }
}

async function readTurns(
  queryable: PostgresHistoryPool | PostgresHistoryClient,
  conversationId: string,
): Promise<ConversationTurn[]> {
  const result = await queryable.query(TURNS_SELECT_SQL, [conversationId]);
  const versionRows = await queryable.query(VERSIONS_SELECT_SQL, [conversationId]);
  const versionsByTurn = new Map<string, AnswerVersion[]>();
  for (const row of versionRows.rows) {
    const turnId = String(row.turn_id);
    const versions = versionsByTurn.get(turnId) ?? [];
    versions.push(mapVersionRow(row));
    versionsByTurn.set(turnId, versions);
  }
  return result.rows.map((row) => mapTurnRow(row, versionsByTurn.get(String(row.turn_id)) ?? []));
}

async function insertVersion(
  queryable: PostgresHistoryClient,
  conversationId: string,
  turnId: string,
  version: AnswerVersion,
): Promise<void> {
  await queryable.query(
    `INSERT INTO "history_answer_versions"
      ("conversation_id", "turn_id", "answer_version_id", "ordinal", "answer", "citations", "outcome", "metadata", "created_at")
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8::jsonb, $9);`,
    [conversationId, turnId, version.answerVersionId, version.ordinal, version.answer,
      JSON.stringify(version.citations), version.outcome,
      version.metadata ? JSON.stringify(version.metadata) : null, version.createdAt],
  );
}

export function createPostgresHistoryRepositories(pool: PostgresHistoryPool): HistoryRepositories {
  assertPool(pool);

  async function findWithQueryable(
    queryable: PostgresHistoryPool | PostgresHistoryClient,
    conversationId: string,
    accountId?: string,
    locked = false,
  ): Promise<ConversationRecord | null> {
    validateConversationId(conversationId, accountId ? 'find-conversation' : 'find-conversation');
    if (accountId !== undefined) validateAccountId(accountId, 'find-conversation');
    try {
      if (locked) await queryable.query(LOCK_SQL, [conversationId]);
      const sql = locked
        ? accountId === undefined
          ? CONVERSATION_SELECT_LOCKED_SQL
          : CONVERSATION_SELECT_LOCKED_FOR_ACCOUNT_SQL
        : accountId === undefined
          ? CONVERSATION_SELECT_SQL
          : CONVERSATION_SELECT_FOR_ACCOUNT_SQL;
      const values = accountId === undefined ? [conversationId] : [conversationId, accountId];
      const result = await queryable.query(sql, values);
      const row = result.rows[0];
      if (!row) return null;
      return mapConversationRow(row, await readTurns(queryable, conversationId));
    } catch (error) {
      throw mapDatabaseError('find-conversation', error);
    }
  }

  async function listByAccountWithQueryable(
    queryable: PostgresHistoryPool | PostgresHistoryClient,
    accountId: string,
  ): Promise<readonly ConversationRecord[]> {
    validateAccountId(accountId, 'list-conversations');
    try {
      const result = await queryable.query(
        `
SELECT "conversation_id", "account_id", "title", "status", "created_at", "updated_at", "deleted_at"
FROM "history_conversations"
WHERE "account_id" = $1 AND "status" = 'active'
ORDER BY "updated_at" DESC;`,
        [accountId],
      );
      const records: ConversationRecord[] = [];
      for (const row of result.rows) {
        records.push(mapConversationRow(row, await readTurns(queryable, String(row.conversation_id))));
      }
      return records;
    } catch (error) {
      throw mapDatabaseError('list-conversations', error);
    }
  }

  async function createWithQueryable(
    queryable: PostgresHistoryClient,
    record: ConversationRecord,
  ): Promise<ConversationRecord> {
    validateRecord(record);
    try {
      await queryable.query(LOCK_SQL, [record.conversationId]);
      await queryable.query(
        `
INSERT INTO "history_conversations" ("conversation_id", "account_id", "title", "status", "created_at", "updated_at", "deleted_at")
VALUES ($1, $2, $3, $4, $5, $6, $7);`,
        [record.conversationId, record.accountId, record.title, record.status, record.createdAt, record.updatedAt, record.deletedAt],
      );
      for (const [ordinal, turn] of record.turns.entries()) {
        validateTurn(turn);
        const selected = turn.answerVersions.find((version) => version.answerVersionId === turn.selectedAnswerVersionId)!;
        await queryable.query(
          `
INSERT INTO "history_turns" ("conversation_id", "turn_id", "ordinal", "question", "answer", "citations", "outcome", "metadata", "selected_answer_version_id", "created_at")
VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8::jsonb, $9, $10);`,
          [record.conversationId, turn.turnId, ordinal, turn.question, selected.answer, JSON.stringify(selected.citations), selected.outcome, selected.metadata ? JSON.stringify(selected.metadata) : null, turn.selectedAnswerVersionId, turn.createdAt],
        );
        for (const version of turn.answerVersions) {
          await insertVersion(queryable, record.conversationId, turn.turnId, version);
        }
      }
      return (await findWithQueryable(queryable, record.conversationId, undefined, false))!;
    } catch (error) {
      throw mapDatabaseError('create-conversation', error);
    }
  }

  async function renameWithQueryable(
    queryable: PostgresHistoryClient,
    conversationId: string,
    title: string,
    updatedAt: string,
  ): Promise<ConversationRecord> {
    validateConversationId(conversationId, 'rename-conversation');
    if (title.trim().length === 0 || title !== title.trim() || title.length > 200 || !Number.isFinite(Date.parse(updatedAt))) {
      throw new PostgresHistoryRepositoryError('invalid-record', 'rename-conversation', 'conversation rename input is invalid');
    }
    try {
      const existing = await findWithQueryable(queryable, conversationId, undefined, true);
      if (!existing) throw new PostgresHistoryRepositoryError('conversation-not-found', 'rename-conversation', 'conversation not found');
      if (existing.status === 'deleted') throw new PostgresHistoryRepositoryError('conversation-deleted', 'rename-conversation', 'conversation is deleted');
      if (Date.parse(updatedAt) < Date.parse(existing.updatedAt)) throw new PostgresHistoryRepositoryError('invalid-record', 'rename-conversation', 'conversation time cannot move backwards');
      await queryable.query(
        'UPDATE "history_conversations" SET "title" = $1, "updated_at" = $2 WHERE "conversation_id" = $3;',
        [title, updatedAt, conversationId],
      );
      return (await findWithQueryable(queryable, conversationId, undefined, false))!;
    } catch (error) {
      throw mapDatabaseError('rename-conversation', error);
    }
  }

  async function appendTurnWithQueryable(
    queryable: PostgresHistoryClient,
    conversationId: string,
    turn: ConversationTurn,
    updatedAt: string,
  ): Promise<ConversationRecord> {
    validateConversationId(conversationId, 'append-turn');
    validateTurn(turn);
    if (!Number.isFinite(Date.parse(updatedAt))) {
      throw new PostgresHistoryRepositoryError('invalid-record', 'append-turn', 'updatedAt is invalid');
    }
    try {
      const existing = await findWithQueryable(queryable, conversationId, undefined, true);
      if (!existing) throw new PostgresHistoryRepositoryError('conversation-not-found', 'append-turn', 'conversation not found');
      if (existing.status === 'deleted') throw new PostgresHistoryRepositoryError('conversation-deleted', 'append-turn', 'conversation is deleted');
      if (existing.turns.some((item) => item.turnId === turn.turnId)) throw new PostgresHistoryRepositoryError('turn-exists', 'append-turn', 'conversation turn already exists');
      if (existing.turns.length >= 100) throw new PostgresHistoryRepositoryError('invalid-record', 'append-turn', 'conversation turn limit reached');
      if (Date.parse(updatedAt) < Date.parse(existing.updatedAt) || Date.parse(turn.createdAt) > Date.parse(updatedAt)) {
        throw new PostgresHistoryRepositoryError('invalid-record', 'append-turn', 'conversation time cannot move backwards');
      }
      const ordinal = existing.turns.length;
      const selected = turn.answerVersions.find((version) => version.answerVersionId === turn.selectedAnswerVersionId)!;
      await queryable.query(
        `
INSERT INTO "history_turns" ("conversation_id", "turn_id", "ordinal", "question", "answer", "citations", "outcome", "metadata", "selected_answer_version_id", "created_at")
VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8::jsonb, $9, $10);`,
        [conversationId, turn.turnId, ordinal, turn.question, selected.answer, JSON.stringify(selected.citations), selected.outcome, selected.metadata ? JSON.stringify(selected.metadata) : null, turn.selectedAnswerVersionId, turn.createdAt],
      );
      for (const version of turn.answerVersions) await insertVersion(queryable, conversationId, turn.turnId, version);
      await queryable.query(
        'UPDATE "history_conversations" SET "updated_at" = $1 WHERE "conversation_id" = $2;',
        [updatedAt, conversationId],
      );
      return (await findWithQueryable(queryable, conversationId, undefined, false))!;
    } catch (error) {
      throw mapDatabaseError('append-turn', error);
    }
  }

  async function appendVersionWithQueryable(
    queryable: PostgresHistoryClient, conversationId: string, turnId: string,
    version: Omit<AnswerVersion, 'ordinal'>, updatedAt: string,
  ): Promise<ConversationRecord> {
    const existing = await findWithQueryable(queryable, conversationId, undefined, true);
    const turn = existing?.turns.find((item) => item.turnId === turnId);
    if (!existing || existing.status !== 'active' || !turn) throw new PostgresHistoryRepositoryError('version-not-found', 'append-version', 'turn not found');
    const replay = turn.answerVersions.find((item) => item.answerVersionId === version.answerVersionId);
    if (replay) {
      const content = {
        answerVersionId: replay.answerVersionId,
        answer: replay.answer,
        citations: replay.citations,
        outcome: replay.outcome,
        ...(replay.metadata ? { metadata: replay.metadata } : {}),
        createdAt: replay.createdAt,
      };
      if (JSON.stringify(content) === JSON.stringify(version)) return existing;
      throw new PostgresHistoryRepositoryError('idempotency-conflict', 'append-version', 'answer version conflicts');
    }
    if (turn.answerVersions.length >= 10) throw new PostgresHistoryRepositoryError('version-limit', 'append-version', 'answer version limit reached');
    const appended = { ...version, ordinal: Math.max(...turn.answerVersions.map((item) => item.ordinal)) + 1 };
    await insertVersion(queryable, conversationId, turnId, appended);
    await queryable.query(
      `UPDATE "history_turns" SET "answer"=$1, "citations"=$2::jsonb, "outcome"=$3, "metadata"=$4::jsonb, "selected_answer_version_id"=$5
       WHERE "conversation_id"=$6 AND "turn_id"=$7;`,
      [appended.answer, JSON.stringify(appended.citations), appended.outcome, appended.metadata ? JSON.stringify(appended.metadata) : null, appended.answerVersionId, conversationId, turnId],
    );
    await queryable.query('UPDATE "history_conversations" SET "updated_at"=$1 WHERE "conversation_id"=$2;', [updatedAt, conversationId]);
    return (await findWithQueryable(queryable, conversationId))!;
  }

  async function selectVersionWithQueryable(
    queryable: PostgresHistoryClient, conversationId: string, turnId: string,
    answerVersionId: string, updatedAt: string,
  ): Promise<ConversationRecord> {
    const existing = await findWithQueryable(queryable, conversationId, undefined, true);
    const version = existing?.turns.find((item) => item.turnId === turnId)?.answerVersions.find((item) => item.answerVersionId === answerVersionId);
    if (!existing || !version) throw new PostgresHistoryRepositoryError('version-not-found', 'select-version', 'answer version not found');
    await queryable.query(
      `UPDATE "history_turns" SET "answer"=$1, "citations"=$2::jsonb, "outcome"=$3, "metadata"=$4::jsonb, "selected_answer_version_id"=$5
       WHERE "conversation_id"=$6 AND "turn_id"=$7;`,
      [version.answer, JSON.stringify(version.citations), version.outcome, version.metadata ? JSON.stringify(version.metadata) : null, answerVersionId, conversationId, turnId],
    );
    await queryable.query('UPDATE "history_conversations" SET "updated_at"=$1 WHERE "conversation_id"=$2;', [updatedAt, conversationId]);
    return (await findWithQueryable(queryable, conversationId))!;
  }

  function reservationRepository(queryable: PostgresHistoryClient): AnswerVersionReservationRepository {
    return {
      async reserve(input) {
        const existing = await findWithQueryable(queryable, input.conversationId, input.accountId, true);
        const turn = existing?.turns.find((item) => item.turnId === input.turnId);
        if (!turn) throw new PostgresHistoryRepositoryError('conversation-not-found', 'reserve-version', 'turn not found');
        await queryable.query('DELETE FROM "history_answer_version_reservations" WHERE "conversation_id"=$1 AND "turn_id"=$2 AND "expires_at" <= $3;', [input.conversationId, input.turnId, input.reservedAt]);
        const replay = await queryable.query('SELECT "account_id", "reserved_at", "expires_at" FROM "history_answer_version_reservations" WHERE "conversation_id"=$1 AND "turn_id"=$2 AND "client_request_id"=$3;', [input.conversationId, input.turnId, input.clientRequestId]);
        if (replay.rows[0]) {
          if (replay.rows[0].account_id !== input.accountId) throw new PostgresHistoryRepositoryError('idempotency-conflict', 'reserve-version', 'reservation conflicts');
          return { reservation: { ...input, reservedAt: normalizeTimestamp(replay.rows[0].reserved_at, 'reserved_at'), expiresAt: normalizeTimestamp(replay.rows[0].expires_at, 'expires_at') }, replayed: true };
        }
        const count = await queryable.query('SELECT count(*)::int AS count FROM "history_answer_version_reservations" WHERE "conversation_id"=$1 AND "turn_id"=$2;', [input.conversationId, input.turnId]);
        if (turn.answerVersions.length + Number(count.rows[0]?.count ?? 0) >= 10) throw new PostgresHistoryRepositoryError('version-limit', 'reserve-version', 'answer version limit reached');
        await queryable.query('INSERT INTO "history_answer_version_reservations" ("conversation_id","turn_id","client_request_id","account_id","reserved_at","expires_at") VALUES ($1,$2,$3,$4,$5,$6);', [input.conversationId, input.turnId, input.clientRequestId, input.accountId, input.reservedAt, input.expiresAt]);
        return { reservation: input, replayed: false };
      },
      async release(conversationId, turnId, clientRequestId, accountId) {
        await queryable.query('DELETE FROM "history_answer_version_reservations" WHERE "conversation_id"=$1 AND "turn_id"=$2 AND "client_request_id"=$3 AND "account_id"=$4;', [conversationId, turnId, clientRequestId, accountId]);
      },
      async finalize(input) {
        await findWithQueryable(queryable, input.conversationId, input.accountId, true);
        const active = await queryable.query('SELECT 1 FROM "history_answer_version_reservations" WHERE "conversation_id"=$1 AND "turn_id"=$2 AND "client_request_id"=$3 AND "account_id"=$4 AND "expires_at" > $5;', [input.conversationId, input.turnId, input.clientRequestId, input.accountId, input.completedAt]);
        if (!active.rows[0]) throw new PostgresHistoryRepositoryError('reservation-not-found', 'finalize-version', 'active reservation not found');
        const record = await appendVersionWithQueryable(queryable, input.conversationId, input.turnId, input.version, input.completedAt);
        await queryable.query('DELETE FROM "history_answer_version_reservations" WHERE "conversation_id"=$1 AND "turn_id"=$2 AND "client_request_id"=$3 AND "account_id"=$4;', [input.conversationId, input.turnId, input.clientRequestId, input.accountId]);
        return record;
      },
    };
  }

  async function deleteWithQueryable(
    queryable: PostgresHistoryClient,
    conversationId: string,
    deletedAt: string,
  ): Promise<ConversationRecord> {
    validateConversationId(conversationId, 'delete-conversation');
    if (!Number.isFinite(Date.parse(deletedAt))) {
      throw new PostgresHistoryRepositoryError('invalid-record', 'delete-conversation', 'deletedAt is invalid');
    }
    try {
      const existing = await findWithQueryable(queryable, conversationId, undefined, true);
      if (!existing) throw new PostgresHistoryRepositoryError('conversation-not-found', 'delete-conversation', 'conversation not found');
      if (existing.status === 'deleted') throw new PostgresHistoryRepositoryError('conversation-deleted', 'delete-conversation', 'conversation is already deleted');
      if (Date.parse(deletedAt) < Date.parse(existing.updatedAt)) throw new PostgresHistoryRepositoryError('invalid-record', 'delete-conversation', 'conversation time cannot move backwards');
      await queryable.query(
        'UPDATE "history_conversations" SET "status" = \'deleted\', "deleted_at" = $1, "updated_at" = $1 WHERE "conversation_id" = $2;',
        [deletedAt, conversationId],
      );
      return (await findWithQueryable(queryable, conversationId, undefined, false))!;
    } catch (error) {
      throw mapDatabaseError('delete-conversation', error);
    }
  }

  const conversations: ConversationHistoryRepository = {
    findById: (conversationId) => findWithQueryable(pool, conversationId),
    findByIdForAccount: (accountId, conversationId) => findWithQueryable(pool, conversationId, accountId),
    listByAccount: (accountId) => listByAccountWithQueryable(pool, accountId),
    create: (record) => withTransaction((transaction) => transaction.conversations.create(record)),
    rename: (conversationId, title, updatedAt) => withTransaction((transaction) => transaction.conversations.rename(conversationId, title, updatedAt)),
    appendTurn: (conversationId, turn, updatedAt) => withTransaction((transaction) => transaction.conversations.appendTurn(conversationId, turn, updatedAt)),
    appendAnswerVersion: (conversationId, turnId, version, updatedAt) => withTransaction((transaction) => transaction.conversations.appendAnswerVersion(conversationId, turnId, version, updatedAt)),
    selectAnswerVersion: (conversationId, turnId, answerVersionId, updatedAt) => withTransaction((transaction) => transaction.conversations.selectAnswerVersion(conversationId, turnId, answerVersionId, updatedAt)),
    markDeleted: (conversationId, deletedAt) => withTransaction((transaction) => transaction.conversations.markDeleted(conversationId, deletedAt)),
  };

  async function withTransaction<T>(
    operation: (repositories: {
      conversations: ConversationHistoryRepository;
      answerVersionReservations: AnswerVersionReservationRepository;
    }) => Promise<T>,
  ): Promise<T> {
    let client: PostgresHistoryClient;
    try {
      client = await pool.connect();
      assertClient(client);
      await client.query('BEGIN');
    } catch (error) {
      throw mapDatabaseError('run-transaction', error);
    }
    try {
      const transaction: ConversationHistoryRepository = {
        findById: (conversationId) => findWithQueryable(client, conversationId, undefined, true),
        findByIdForAccount: (accountId, conversationId) => findWithQueryable(client, conversationId, accountId, true),
        listByAccount: (accountId) => listByAccountWithQueryable(client, accountId),
        create: (record) => createWithQueryable(client, record),
        rename: (conversationId, title, updatedAt) => renameWithQueryable(client, conversationId, title, updatedAt),
        appendTurn: (conversationId, turn, updatedAt) => appendTurnWithQueryable(client, conversationId, turn, updatedAt),
        appendAnswerVersion: (conversationId, turnId, version, updatedAt) => appendVersionWithQueryable(client, conversationId, turnId, version, updatedAt),
        selectAnswerVersion: (conversationId, turnId, answerVersionId, updatedAt) => selectVersionWithQueryable(client, conversationId, turnId, answerVersionId, updatedAt),
        markDeleted: (conversationId, deletedAt) => deleteWithQueryable(client, conversationId, deletedAt),
      };
      const result = await operation({ conversations: transaction, answerVersionReservations: reservationRepository(client) });
      await client.query('COMMIT');
      return result;
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        throw new AggregateError([error, rollbackError], 'history transaction rollback failed');
      }
      throw error;
    } finally {
      client.release();
    }
  }

  const answerVersionReservations: AnswerVersionReservationRepository = {
    reserve: (input) => withTransaction(({ answerVersionReservations }) => answerVersionReservations.reserve(input)),
    release: (...args) => withTransaction(({ answerVersionReservations }) => answerVersionReservations.release(...args)),
    finalize: (input) => withTransaction(({ answerVersionReservations }) => answerVersionReservations.finalize(input)),
  };
  return { conversations, answerVersionReservations, withTransaction } satisfies HistoryRepositories;
}
