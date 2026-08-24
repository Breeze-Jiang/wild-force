import {
  validateQuotaBucketRecord,
  type QuotaBucketRecord,
  type QuotaRepository,
  type QuotaRepositoryTransactionView,
} from './quota-repository';

export type PostgresQuotaQueryResult = {
  rows: Array<Record<string, unknown>>;
};

export type PostgresQuotaClient = {
  query(sql: string, values?: readonly unknown[]): Promise<PostgresQuotaQueryResult>;
  release(): void;
};

export type PostgresQuotaPool = {
  query(sql: string, values?: readonly unknown[]): Promise<PostgresQuotaQueryResult>;
  connect(): Promise<PostgresQuotaClient>;
};

export type PostgresQuotaRepositoryErrorCode = 'invalid-record' | 'transaction-failed';
export type PostgresQuotaRepositoryOperation = 'find' | 'upsert' | 'run-transaction';

export class PostgresQuotaRepositoryError extends Error {
  readonly code: PostgresQuotaRepositoryErrorCode;
  readonly operation: PostgresQuotaRepositoryOperation;

  constructor(
    code: PostgresQuotaRepositoryErrorCode,
    operation: PostgresQuotaRepositoryOperation,
    message: string,
  ) {
    super(message);
    this.name = 'PostgresQuotaRepositoryError';
    this.code = code;
    this.operation = operation;
  }
}

const LOCK_SQL = 'SELECT pg_advisory_xact_lock(hashtextextended($1, 0));';
const BUCKET_SELECT_SQL = `
SELECT "bucket_id", "identity", "quota_limit", "used", "reset_at", "updated_at"
FROM "auth_quota_buckets"
WHERE "bucket_id" = $1
FOR UPDATE;`;
const BUCKET_SELECT_NO_LOCK_SQL = `
SELECT "bucket_id", "identity", "quota_limit", "used", "reset_at", "updated_at"
FROM "auth_quota_buckets"
WHERE "bucket_id" = $1;`;
const KEY_SELECT_SQL = `
SELECT "idempotency_key"
FROM "auth_quota_idempotency_keys"
WHERE "bucket_id" = $1
ORDER BY "idempotency_key";`;

function isNonBlank(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.trim() === value;
}

function normalizeTimestamp(value: unknown, field: string): string {
  const date = value instanceof Date ? value : typeof value === 'string' ? new Date(value) : null;
  if (!date || !Number.isFinite(date.getTime())) {
    throw new PostgresQuotaRepositoryError('invalid-record', 'find', `${field} is invalid`);
  }
  return date.toISOString();
}

function wrapQueryError(
  operation: PostgresQuotaRepositoryOperation,
  error: unknown,
): PostgresQuotaRepositoryError {
  if (error instanceof PostgresQuotaRepositoryError) return error;
  return new PostgresQuotaRepositoryError(
    'transaction-failed',
    operation,
    'postgres quota repository operation failed',
  );
}

function assertPool(value: unknown): asserts value is PostgresQuotaPool {
  if (
    !value ||
    typeof value !== 'object' ||
    !('query' in value) ||
    typeof value.query !== 'function' ||
    !('connect' in value) ||
    typeof value.connect !== 'function'
  ) {
    throw new PostgresQuotaRepositoryError(
      'invalid-record',
      'run-transaction',
      'pool is invalid',
    );
  }
}

function assertClient(value: unknown): asserts value is PostgresQuotaClient {
  if (
    !value ||
    typeof value !== 'object' ||
    !('query' in value) ||
    typeof value.query !== 'function' ||
    !('release' in value) ||
    typeof value.release !== 'function'
  ) {
    throw new PostgresQuotaRepositoryError(
      'transaction-failed',
      'run-transaction',
      'postgres client is invalid',
    );
  }
}

function mapRecordRow(row: Record<string, unknown>, keys: readonly string[]): QuotaBucketRecord {
  const bucketId = row.bucket_id;
  const identity = row.identity;
  const limit = row.quota_limit;
  const used = row.used;
  if (
    !isNonBlank(bucketId) ||
    (identity !== 'guest' && identity !== 'account') ||
    typeof limit !== 'number' ||
    typeof used !== 'number'
  ) {
    throw new PostgresQuotaRepositoryError('invalid-record', 'find', 'quota bucket row is invalid');
  }
  const record: QuotaBucketRecord = {
    bucketId,
    identity,
    limit,
    used,
    resetAt: normalizeTimestamp(row.reset_at, 'reset_at'),
    updatedAt: normalizeTimestamp(row.updated_at, 'updated_at'),
    seenIdempotencyKeys: new Set(keys),
  };
  try {
    validateQuotaBucketRecord(record);
  } catch {
    throw new PostgresQuotaRepositoryError('invalid-record', 'find', 'quota bucket row is invalid');
  }
  return record;
}

function mapKeyRows(rows: readonly Record<string, unknown>[]): string[] {
  const keys: string[] = [];
  for (const row of rows) {
    const key = row.idempotency_key;
    if (!isNonBlank(key)) {
      throw new PostgresQuotaRepositoryError('invalid-record', 'find', 'quota idempotency rows are invalid');
    }
    keys.push(key);
  }
  if (new Set(keys).size !== keys.length) {
    throw new PostgresQuotaRepositoryError('invalid-record', 'find', 'quota idempotency rows are invalid');
  }
  return keys;
}

export function createPostgresQuotaRepository(pool: PostgresQuotaPool): QuotaRepository {
  assertPool(pool);

  async function findWithQueryable(
    queryable: PostgresQuotaPool | PostgresQuotaClient,
    bucketId: string,
    lock: boolean,
  ): Promise<QuotaBucketRecord | null> {
    if (!isNonBlank(bucketId)) {
      throw new PostgresQuotaRepositoryError('invalid-record', 'find', 'bucket id must not be blank');
    }
    try {
      if (lock) await queryable.query(LOCK_SQL, [bucketId]);
      const result = await queryable.query(lock ? BUCKET_SELECT_SQL : BUCKET_SELECT_NO_LOCK_SQL, [bucketId]);
      const row = result.rows[0];
      if (!row) return null;
      const keysResult = await queryable.query(KEY_SELECT_SQL, [bucketId]);
      return mapRecordRow(row, mapKeyRows(keysResult.rows));
    } catch (error) {
      throw wrapQueryError('find', error);
    }
  }

  async function upsertWithQueryable(
    queryable: PostgresQuotaClient,
    record: QuotaBucketRecord,
  ): Promise<QuotaBucketRecord> {
    try {
      validateQuotaBucketRecord(record);
    } catch {
      throw new PostgresQuotaRepositoryError('invalid-record', 'upsert', 'quota bucket record is invalid');
    }
    const existing = await findWithQueryable(queryable, record.bucketId, true);
    if (existing && existing.identity !== record.identity) {
      throw new PostgresQuotaRepositoryError(
        'invalid-record',
        'upsert',
        'quota bucket identity cannot change',
      );
    }
    try {
      await queryable.query(
        `
INSERT INTO "auth_quota_buckets" ("bucket_id", "identity", "quota_limit", "used", "reset_at", "updated_at")
VALUES ($1, $2, $3, $4, $5, $6)
ON CONFLICT ("bucket_id") DO UPDATE SET
  "identity" = EXCLUDED."identity",
  "quota_limit" = EXCLUDED."quota_limit",
  "used" = EXCLUDED."used",
  "reset_at" = EXCLUDED."reset_at",
  "updated_at" = EXCLUDED."updated_at";`,
        [record.bucketId, record.identity, record.limit, record.used, record.resetAt, record.updatedAt],
      );
      await queryable.query('DELETE FROM "auth_quota_idempotency_keys" WHERE "bucket_id" = $1;', [record.bucketId]);
      const keys = [...record.seenIdempotencyKeys];
      if (keys.length > 0) {
        await queryable.query(
          `
INSERT INTO "auth_quota_idempotency_keys" ("bucket_id", "idempotency_key")
SELECT $1, unnest($2::text[]);`,
          [record.bucketId, keys],
        );
      }
      return { ...record, seenIdempotencyKeys: new Set(keys) };
    } catch (error) {
      throw wrapQueryError('upsert', error);
    }
  }

  async function withTransaction<T>(
    operation: (transaction: QuotaRepositoryTransactionView) => Promise<T>,
  ): Promise<T> {
    let client: PostgresQuotaClient;
    try {
      client = await pool.connect();
      assertClient(client);
      await client.query('BEGIN');
    } catch (error) {
      throw wrapQueryError('run-transaction', error);
    }
    try {
      const transaction: QuotaRepositoryTransactionView = {
        find: (bucketId) => findWithQueryable(client, bucketId, true),
        upsert: (record) => upsertWithQueryable(client, record),
      };
      const result = await operation(transaction);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        throw new AggregateError([error, rollbackError], 'quota transaction rollback failed');
      }
      throw error;
    } finally {
      client.release();
    }
  }

  return {
    async find(bucketId) {
      return findWithQueryable(pool, bucketId, false);
    },
    async upsert(record) {
      return withTransaction((transaction) => transaction.upsert(record));
    },
    withTransaction,
  };
}
