import {
  feedbackSubmissionSchema,
  type FeedbackSubmission,
} from '@wild-force/contracts/feedback';
import {
  FeedbackRepositoryError,
  type FeedbackAuditRecord,
  type FeedbackRecord,
  type FeedbackRepositories,
  type FeedbackRepositoryTransactionView,
} from './repository';

export type PostgresFeedbackQueryResult = { rows: Array<Record<string, unknown>> };

export type PostgresFeedbackClient = {
  query(sql: string, values?: readonly unknown[]): Promise<PostgresFeedbackQueryResult>;
  release(): void;
};

export type PostgresFeedbackPool = {
  query(sql: string, values?: readonly unknown[]): Promise<PostgresFeedbackQueryResult>;
  connect(): Promise<PostgresFeedbackClient>;
};

const LOCK_SQL = 'SELECT pg_advisory_xact_lock(hashtextextended($1, 0));';

function isNonBlank(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.trim() === value;
}

function normalizeTimestamp(value: unknown, operation: 'find-feedback' | 'find-audit'): string {
  const date = value instanceof Date ? value : typeof value === 'string' ? new Date(value) : null;
  if (!date || !Number.isFinite(date.getTime())) {
    throw new FeedbackRepositoryError('invalid-record', operation, 'feedback timestamp is invalid');
  }
  return date.toISOString();
}

function mapSubmissionRow(row: Record<string, unknown>): FeedbackRecord {
  if (!isNonBlank(row.feedback_id) || !isNonBlank(row.account_id)) {
    throw new FeedbackRepositoryError('invalid-record', 'find-feedback', 'feedback row metadata is invalid');
  }
  let submission: FeedbackSubmission;
  try {
    submission = feedbackSubmissionSchema.parse({
      feedbackId: row.feedback_id,
      answerId: row.answer_id,
      conversationId: row.conversation_id ?? undefined,
      question: row.question,
      answer: row.answer,
      vote: row.vote,
      reasons: row.reasons,
      note: row.note,
      sources: row.sources,
      modelVersion: row.model_version,
      knowledgeVersion: row.knowledge_version,
      purposeAcknowledged: row.purpose_acknowledged,
      submittedAt: normalizeTimestamp(row.submitted_at, 'find-feedback'),
    });
  } catch {
    throw new FeedbackRepositoryError('invalid-record', 'find-feedback', 'feedback submission row is invalid');
  }
  return {
    accountId: row.account_id,
    createdAt: normalizeTimestamp(row.created_at, 'find-feedback'),
    submission,
  };
}

function mapAuditRow(row: Record<string, unknown>): FeedbackAuditRecord {
  if (
    !isNonBlank(row.audit_id) ||
    !isNonBlank(row.feedback_id) ||
    !isNonBlank(row.account_id) ||
    row.action !== 'submitted'
  ) {
    throw new FeedbackRepositoryError('invalid-record', 'find-audit', 'feedback audit row is invalid');
  }
  return {
    auditId: row.audit_id,
    feedbackId: row.feedback_id,
    accountId: row.account_id,
    action: 'submitted',
    occurredAt: normalizeTimestamp(row.occurred_at, 'find-audit'),
  };
}

function assertPool(value: unknown): asserts value is PostgresFeedbackPool {
  if (
    !value ||
    typeof value !== 'object' ||
    !('query' in value) ||
    typeof value.query !== 'function' ||
    !('connect' in value) ||
    typeof value.connect !== 'function'
  ) {
    throw new FeedbackRepositoryError('invalid-record', 'run-transaction', 'feedback pool is invalid');
  }
}

function assertClient(value: unknown): asserts value is PostgresFeedbackClient {
  if (
    !value ||
    typeof value !== 'object' ||
    !('query' in value) ||
    typeof value.query !== 'function' ||
    !('release' in value) ||
    typeof value.release !== 'function'
  ) {
    throw new FeedbackRepositoryError('invalid-record', 'run-transaction', 'feedback client is invalid');
  }
}

function mapQueryError(operation: 'create-feedback' | 'append-audit' | 'run-transaction', error: unknown): never {
  if (error instanceof FeedbackRepositoryError) throw error;
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? (error as { code?: unknown }).code
      : undefined;
  if (code === '23505') {
    throw new FeedbackRepositoryError(
      operation === 'append-audit' ? 'audit-exists' : 'feedback-exists',
      operation,
      'feedback record already exists',
    );
  }
  throw new FeedbackRepositoryError('audit-failure', operation, 'feedback database operation failed');
}

const FEEDBACK_COLUMNS = `
  "feedback_id", "account_id", "answer_id", "conversation_id", "question", "answer", "vote",
  "reasons", "note", "sources", "model_version", "knowledge_version", "purpose_acknowledged",
  "submitted_at", "created_at"`;

function createView(queryable: PostgresFeedbackPool | PostgresFeedbackClient): FeedbackRepositoryTransactionView {
  const feedbacks = {
    async findById(feedbackId: string) {
      if (!isNonBlank(feedbackId)) {
        throw new FeedbackRepositoryError('invalid-record', 'find-feedback', 'feedback id must not be blank');
      }
      try {
        const result = await queryable.query(
          `SELECT ${FEEDBACK_COLUMNS} FROM "feedback_submissions" WHERE "feedback_id" = $1;`,
          [feedbackId],
        );
        return result.rows[0] ? mapSubmissionRow(result.rows[0]) : null;
      } catch (error) {
        return mapQueryError('create-feedback', error);
      }
    },
    async findByIdForAccount(accountId: string, feedbackId: string) {
      if (!isNonBlank(accountId) || !isNonBlank(feedbackId)) {
        throw new FeedbackRepositoryError('invalid-record', 'find-feedback', 'feedback scope is invalid');
      }
      try {
        const result = await queryable.query(
          `SELECT ${FEEDBACK_COLUMNS} FROM "feedback_submissions" WHERE "account_id" = $1 AND "feedback_id" = $2;`,
          [accountId, feedbackId],
        );
        return result.rows[0] ? mapSubmissionRow(result.rows[0]) : null;
      } catch (error) {
        return mapQueryError('create-feedback', error);
      }
    },
    async create(record: FeedbackRecord) {
      if (!isNonBlank(record.accountId)) {
        throw new FeedbackRepositoryError('invalid-record', 'create-feedback', 'feedback account is invalid');
      }
      try {
        feedbackSubmissionSchema.parse(record.submission);
      } catch {
        throw new FeedbackRepositoryError('invalid-record', 'create-feedback', 'feedback submission is invalid');
      }
      try {
        await queryable.query(
          `INSERT INTO "feedback_submissions" (${FEEDBACK_COLUMNS}) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15);`,
          [
            record.submission.feedbackId,
            record.accountId,
            record.submission.answerId,
            record.submission.conversationId ?? null,
            record.submission.question,
            record.submission.answer,
            record.submission.vote,
            JSON.stringify(record.submission.reasons),
            record.submission.note,
            JSON.stringify(record.submission.sources),
            record.submission.modelVersion,
            record.submission.knowledgeVersion,
            record.submission.purposeAcknowledged,
            record.submission.submittedAt,
            record.createdAt,
          ],
        );
        return record;
      } catch (error) {
        return mapQueryError('create-feedback', error);
      }
    },
  };

  const audits = {
    async findByFeedbackId(feedbackId: string) {
      if (!isNonBlank(feedbackId)) {
        throw new FeedbackRepositoryError('invalid-record', 'find-audit', 'feedback id must not be blank');
      }
      try {
        const result = await queryable.query(
          'SELECT "audit_id", "feedback_id", "account_id", "action", "occurred_at" FROM "feedback_audits" WHERE "feedback_id" = $1;',
          [feedbackId],
        );
        return result.rows[0] ? mapAuditRow(result.rows[0]) : null;
      } catch (error) {
        return mapQueryError('append-audit', error);
      }
    },
    async append(record: FeedbackAuditRecord) {
      if (!isNonBlank(record.auditId) || !isNonBlank(record.feedbackId) || !isNonBlank(record.accountId)) {
        throw new FeedbackRepositoryError('invalid-record', 'append-audit', 'feedback audit is invalid');
      }
      try {
        await queryable.query(
          'INSERT INTO "feedback_audits" ("audit_id", "feedback_id", "account_id", "action", "occurred_at") VALUES ($1, $2, $3, $4, $5);',
          [record.auditId, record.feedbackId, record.accountId, record.action, record.occurredAt],
        );
        return record;
      } catch (error) {
        return mapQueryError('append-audit', error);
      }
    },
  };

  return { feedbacks, audits };
}

export function createPostgresFeedbackRepositories(pool: PostgresFeedbackPool): FeedbackRepositories {
  assertPool(pool);

  async function withTransaction<T>(
    operation: (repositories: FeedbackRepositoryTransactionView) => Promise<T>,
  ): Promise<T> {
    let client: PostgresFeedbackClient;
    try {
      client = await pool.connect();
      assertClient(client);
      await client.query('BEGIN');
    } catch (error) {
      return mapQueryError('run-transaction', error);
    }
    try {
      const transaction = createView(client);
      const result = await operation({
        ...transaction,
        feedbacks: {
          ...transaction.feedbacks,
          async create(record) {
            await client.query(LOCK_SQL, [record.submission.feedbackId]);
            return transaction.feedbacks.create(record);
          },
        },
        audits: {
          ...transaction.audits,
          async append(record) {
            await client.query(LOCK_SQL, [record.feedbackId]);
            return transaction.audits.append(record);
          },
        },
      });
      await client.query('COMMIT');
      return result;
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        throw new AggregateError([error, rollbackError], 'feedback transaction rollback failed');
      }
      throw error;
    } finally {
      client.release();
    }
  }

  return {
    ...createView(pool),
    withTransaction,
  };
}
