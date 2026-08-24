import {
  conversationRecordSchema,
  conversationTurnSchema,
  type ConversationRecord,
  type ConversationTurn,
  type AnswerVersion,
} from '@wild-force/contracts/history';

export type HistoryRepositoryErrorCode =
  | 'invalid-record'
  | 'conversation-exists'
  | 'conversation-not-found'
  | 'turn-exists'
  | 'version-limit'
  | 'version-not-found'
  | 'reservation-not-found'
  | 'idempotency-conflict'
  | 'conversation-deleted'
  | 'transaction-conflict'
  | 'transaction-failed';

export type HistoryRepositoryOperation =
  | 'create-conversation'
  | 'find-conversation'
  | 'list-conversations'
  | 'rename-conversation'
  | 'append-turn'
  | 'append-version'
  | 'select-version'
  | 'reserve-version'
  | 'release-version-reservation'
  | 'finalize-version'
  | 'delete-conversation'
  | 'run-transaction';

export class HistoryRepositoryError extends Error {
  readonly code: HistoryRepositoryErrorCode;
  readonly operation: HistoryRepositoryOperation;

  constructor(code: HistoryRepositoryErrorCode, operation: HistoryRepositoryOperation, message: string) {
    super(message);
    this.name = 'HistoryRepositoryError';
    this.code = code;
    this.operation = operation;
  }
}

export type ConversationHistoryRepository = {
  findById(conversationId: string): Promise<ConversationRecord | null>;
  findByIdForAccount(accountId: string, conversationId: string): Promise<ConversationRecord | null>;
  listByAccount(accountId: string): Promise<readonly ConversationRecord[]>;
  create(record: ConversationRecord): Promise<ConversationRecord>;
  rename(conversationId: string, title: string, updatedAt: string): Promise<ConversationRecord>;
  appendTurn(conversationId: string, turn: ConversationTurn, updatedAt: string): Promise<ConversationRecord>;
  appendAnswerVersion(
    conversationId: string,
    turnId: string,
    version: Omit<AnswerVersion, 'ordinal'>,
    updatedAt: string,
  ): Promise<ConversationRecord>;
  selectAnswerVersion(
    conversationId: string,
    turnId: string,
    answerVersionId: string,
    updatedAt: string,
  ): Promise<ConversationRecord>;
  markDeleted(conversationId: string, deletedAt: string): Promise<ConversationRecord>;
};

export type AnswerVersionReservation = {
  conversationId: string;
  turnId: string;
  clientRequestId: string;
  accountId: string;
  reservedAt: string;
  expiresAt: string;
};

export type AnswerVersionReservationRepository = {
  reserve(input: AnswerVersionReservation): Promise<{ reservation: AnswerVersionReservation; replayed: boolean }>;
  release(conversationId: string, turnId: string, clientRequestId: string, accountId: string): Promise<void>;
  finalize(input: {
    conversationId: string;
    turnId: string;
    clientRequestId: string;
    accountId: string;
    version: Omit<AnswerVersion, 'ordinal'>;
    completedAt: string;
  }): Promise<ConversationRecord>;
};

export type HistoryRepositories = {
  conversations: ConversationHistoryRepository;
  answerVersionReservations: AnswerVersionReservationRepository;
  withTransaction<T>(
    operation: (repositories: {
      conversations: ConversationHistoryRepository;
      answerVersionReservations: AnswerVersionReservationRepository;
    }) => Promise<T>,
  ): Promise<T>;
};

export type InMemoryHistoryRepositoryOptions = {
  failAfterMutation?: HistoryRepositoryOperation;
};

function cloneTurn(turn: ConversationTurn): ConversationTurn {
  return {
    ...turn,
    answerVersions: turn.answerVersions.map((version) => ({
      ...version,
      citations: version.citations.map((citation) => ({ ...citation })),
      ...(version.metadata ? { metadata: { ...version.metadata } } : {}),
    })),
  };
}

function cloneRecord(record: ConversationRecord): ConversationRecord {
  return { ...record, turns: record.turns.map(cloneTurn) };
}

function validateRecord(record: ConversationRecord): void {
  try {
    conversationRecordSchema.parse(record);
  } catch {
    throw new HistoryRepositoryError('invalid-record', 'create-conversation', 'conversation record is invalid');
  }
}

function validateTimestamp(value: string, operation: HistoryRepositoryOperation): void {
  if (!Number.isFinite(Date.parse(value))) {
    throw new HistoryRepositoryError('invalid-record', operation, 'conversation timestamp is invalid');
  }
}

function validateTitle(title: string): void {
  if (title.trim().length === 0 || title !== title.trim() || title.length > 200) {
    throw new HistoryRepositoryError('invalid-record', 'rename-conversation', 'conversation title is invalid');
  }
}

type State = {
  conversations: Map<string, ConversationRecord>;
  reservations: Map<string, AnswerVersionReservation>;
};

const reservationKey = (conversationId: string, turnId: string, clientRequestId: string) =>
  `${conversationId}\u0000${turnId}\u0000${clientRequestId}`;

function cloneState(state: State): State {
  return {
    conversations: new Map([...state.conversations].map(([id, record]) => [id, cloneRecord(record)])),
    reservations: new Map([...state.reservations].map(([id, reservation]) => [id, { ...reservation }])),
  };
}

function createView(
  getState: () => State,
  options: InMemoryHistoryRepositoryOptions,
  onMutation: () => void,
  allowFailureInjection: boolean,
): ConversationHistoryRepository {
  const fail = (operation: HistoryRepositoryOperation) => {
    if (allowFailureInjection && options.failAfterMutation === operation) {
      throw new HistoryRepositoryError('invalid-record', operation, 'in-memory mutation failed');
    }
  };

  return {
    async findById(conversationId) {
      const record = getState().conversations.get(conversationId);
      return record ? cloneRecord(record) : null;
    },
    async findByIdForAccount(accountId, conversationId) {
      const record = getState().conversations.get(conversationId);
      return record && record.accountId === accountId && record.status === 'active'
        ? cloneRecord(record)
        : null;
    },
    async listByAccount(accountId) {
      return [...getState().conversations.values()]
        .filter((record) => record.accountId === accountId && record.status === 'active')
        .sort((left, right) => Date.parse(right.updatedAt) - Date.parse(left.updatedAt))
        .map(cloneRecord);
    },
    async create(record) {
      validateRecord(record);
      const state = getState();
      if (state.conversations.has(record.conversationId)) {
        throw new HistoryRepositoryError('conversation-exists', 'create-conversation', 'conversation already exists');
      }
      state.conversations.set(record.conversationId, cloneRecord(record));
      fail('create-conversation');
      onMutation();
      return cloneRecord(record);
    },
    async rename(conversationId, title, updatedAt) {
      validateTitle(title);
      validateTimestamp(updatedAt, 'rename-conversation');
      const state = getState();
      const record = state.conversations.get(conversationId);
      if (!record) throw new HistoryRepositoryError('conversation-not-found', 'rename-conversation', 'conversation not found');
      if (record.status === 'deleted') throw new HistoryRepositoryError('conversation-deleted', 'rename-conversation', 'conversation is deleted');
      if (Date.parse(updatedAt) < Date.parse(record.updatedAt)) throw new HistoryRepositoryError('invalid-record', 'rename-conversation', 'conversation time cannot move backwards');
      record.title = title;
      record.updatedAt = updatedAt;
      fail('rename-conversation');
      onMutation();
      return cloneRecord(record);
    },
    async appendTurn(conversationId, turn, updatedAt) {
      try { conversationTurnSchema.parse(turn); } catch {
        throw new HistoryRepositoryError('invalid-record', 'append-turn', 'conversation turn is invalid');
      }
      validateTimestamp(updatedAt, 'append-turn');
      const state = getState();
      const record = state.conversations.get(conversationId);
      if (!record) throw new HistoryRepositoryError('conversation-not-found', 'append-turn', 'conversation not found');
      if (record.status === 'deleted') throw new HistoryRepositoryError('conversation-deleted', 'append-turn', 'conversation is deleted');
      if (Date.parse(updatedAt) < Date.parse(record.updatedAt) || Date.parse(turn.createdAt) > Date.parse(updatedAt)) throw new HistoryRepositoryError('invalid-record', 'append-turn', 'conversation time cannot move backwards');
      if (record.turns.some((item) => item.turnId === turn.turnId)) throw new HistoryRepositoryError('turn-exists', 'append-turn', 'conversation turn already exists');
      if (record.turns.length >= 100) throw new HistoryRepositoryError('invalid-record', 'append-turn', 'conversation turn limit reached');
      record.turns.push(cloneTurn(turn));
      record.updatedAt = updatedAt;
      fail('append-turn');
      onMutation();
      return cloneRecord(record);
    },
    async appendAnswerVersion(conversationId, turnId, version, updatedAt) {
      validateTimestamp(updatedAt, 'append-version');
      const record = getState().conversations.get(conversationId);
      if (!record || record.status === 'deleted') throw new HistoryRepositoryError('conversation-not-found', 'append-version', 'conversation not found');
      const turn = record.turns.find((item) => item.turnId === turnId);
      if (!turn) throw new HistoryRepositoryError('version-not-found', 'append-version', 'turn not found');
      const replay = turn.answerVersions.find((item) => item.answerVersionId === version.answerVersionId);
      if (replay) {
        const comparable = { ...replay, ordinal: undefined };
        if (JSON.stringify(comparable) === JSON.stringify({ ...version, ordinal: undefined })) return cloneRecord(record);
        throw new HistoryRepositoryError('idempotency-conflict', 'append-version', 'answer version id conflicts');
      }
      if (turn.answerVersions.length >= 10) throw new HistoryRepositoryError('version-limit', 'append-version', 'answer version limit reached');
      const appended = { ...version, ordinal: Math.max(...turn.answerVersions.map((item) => item.ordinal)) + 1 };
      turn.answerVersions.push(appended);
      turn.selectedAnswerVersionId = appended.answerVersionId;
      record.updatedAt = updatedAt;
      fail('append-version');
      onMutation();
      return cloneRecord(record);
    },
    async selectAnswerVersion(conversationId, turnId, answerVersionId, updatedAt) {
      validateTimestamp(updatedAt, 'select-version');
      const record = getState().conversations.get(conversationId);
      const turn = record?.turns.find((item) => item.turnId === turnId);
      if (!record || record.status === 'deleted' || !turn || !turn.answerVersions.some((item) => item.answerVersionId === answerVersionId)) {
        throw new HistoryRepositoryError('version-not-found', 'select-version', 'answer version not found');
      }
      turn.selectedAnswerVersionId = answerVersionId;
      record.updatedAt = updatedAt;
      fail('select-version');
      onMutation();
      return cloneRecord(record);
    },
    async markDeleted(conversationId, deletedAt) {
      validateTimestamp(deletedAt, 'delete-conversation');
      const state = getState();
      const record = state.conversations.get(conversationId);
      if (!record) throw new HistoryRepositoryError('conversation-not-found', 'delete-conversation', 'conversation not found');
      if (record.status === 'deleted') throw new HistoryRepositoryError('conversation-deleted', 'delete-conversation', 'conversation is already deleted');
      if (Date.parse(deletedAt) < Date.parse(record.updatedAt)) throw new HistoryRepositoryError('invalid-record', 'delete-conversation', 'conversation time cannot move backwards');
      record.status = 'deleted';
      record.deletedAt = deletedAt;
      record.updatedAt = deletedAt;
      fail('delete-conversation');
      onMutation();
      return cloneRecord(record);
    },
  };
}

function createReservationView(
  getState: () => State,
  conversations: ConversationHistoryRepository,
  options: InMemoryHistoryRepositoryOptions,
  onMutation: () => void,
  allowFailureInjection: boolean,
): AnswerVersionReservationRepository {
  const fail = (operation: HistoryRepositoryOperation) => {
    if (allowFailureInjection && options.failAfterMutation === operation) {
      throw new HistoryRepositoryError('transaction-failed', operation, 'in-memory mutation failed');
    }
  };
  return {
    async reserve(input) {
      validateTimestamp(input.reservedAt, 'reserve-version');
      validateTimestamp(input.expiresAt, 'reserve-version');
      if (Date.parse(input.expiresAt) <= Date.parse(input.reservedAt)) {
        throw new HistoryRepositoryError('invalid-record', 'reserve-version', 'reservation expiry is invalid');
      }
      const state = getState();
      const record = state.conversations.get(input.conversationId);
      const turn = record?.turns.find((item) => item.turnId === input.turnId);
      if (!record || record.status !== 'active' || record.accountId !== input.accountId || !turn) {
        throw new HistoryRepositoryError('conversation-not-found', 'reserve-version', 'turn not found');
      }
      for (const [key, reservation] of state.reservations) {
        if (reservation.conversationId === input.conversationId && reservation.turnId === input.turnId && Date.parse(reservation.expiresAt) <= Date.parse(input.reservedAt)) {
          state.reservations.delete(key);
        }
      }
      const key = reservationKey(input.conversationId, input.turnId, input.clientRequestId);
      const existing = state.reservations.get(key);
      if (existing) {
        if (existing.accountId !== input.accountId) throw new HistoryRepositoryError('idempotency-conflict', 'reserve-version', 'reservation conflicts');
        return { reservation: { ...existing }, replayed: true };
      }
      const active = [...state.reservations.values()].filter((item) => item.conversationId === input.conversationId && item.turnId === input.turnId).length;
      if (turn.answerVersions.length + active >= 10) throw new HistoryRepositoryError('version-limit', 'reserve-version', 'answer version limit reached');
      state.reservations.set(key, { ...input });
      fail('reserve-version');
      onMutation();
      return { reservation: { ...input }, replayed: false };
    },
    async release(conversationId, turnId, clientRequestId, accountId) {
      const state = getState();
      const key = reservationKey(conversationId, turnId, clientRequestId);
      const existing = state.reservations.get(key);
      if (existing && existing.accountId === accountId) {
        state.reservations.delete(key);
        fail('release-version-reservation');
        onMutation();
      }
    },
    async finalize(input) {
      const state = getState();
      const key = reservationKey(input.conversationId, input.turnId, input.clientRequestId);
      const reservation = state.reservations.get(key);
      if (!reservation || reservation.accountId !== input.accountId || Date.parse(reservation.expiresAt) <= Date.parse(input.completedAt)) {
        throw new HistoryRepositoryError('reservation-not-found', 'finalize-version', 'active reservation not found');
      }
      const record = await conversations.appendAnswerVersion(input.conversationId, input.turnId, input.version, input.completedAt);
      state.reservations.delete(key);
      fail('finalize-version');
      onMutation();
      return record;
    },
  };
}

export function createInMemoryHistoryRepositories(options: InMemoryHistoryRepositoryOptions = {}): HistoryRepositories {
  let state: State = { conversations: new Map(), reservations: new Map() };
  let revision = 0;
  let transactionTail = Promise.resolve();
  const conversations = createView(() => state, options, () => { revision += 1; }, false);
  const repositories = {
    conversations,
    answerVersionReservations: createReservationView(() => state, conversations, options, () => { revision += 1; }, false),
  };

  async function withTransaction<T>(
    operation: (repositories: { conversations: ConversationHistoryRepository; answerVersionReservations: AnswerVersionReservationRepository }) => Promise<T>,
  ): Promise<T> {
    const previous = transactionTail;
    let release!: () => void;
    transactionTail = new Promise<void>((resolve) => { release = resolve; });
    await previous;
    const baselineRevision = revision;
    const transactionState = cloneState(state);
    try {
      const transactionConversations = createView(() => transactionState, options, () => undefined, true);
      const result = await operation({
        conversations: transactionConversations,
        answerVersionReservations: createReservationView(() => transactionState, transactionConversations, options, () => undefined, true),
      });
      if (revision !== baselineRevision) throw new HistoryRepositoryError('transaction-conflict', 'run-transaction', 'transaction base changed during operation');
      state = transactionState;
      revision += 1;
      return result;
    } finally {
      release();
    }
  }

  return { ...repositories, withTransaction };
}
