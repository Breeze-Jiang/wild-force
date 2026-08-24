import { describe, expect, it } from 'vitest';
import {
  createPostgresQuotaRepository,
  type PostgresQuotaPool,
} from './postgres-quota-repository';

const record = {
  bucketId: 'guest:test-device',
  identity: 'guest' as const,
  limit: 10,
  used: 1,
  resetAt: '2026-08-11T01:00:00.000Z',
  updatedAt: '2026-08-11T00:00:00.000Z',
  seenIdempotencyKeys: new Set(['request-1']),
};

function createFakePool(): PostgresQuotaPool & { statements: string[]; values: unknown[][] } {
  const statements: string[] = [];
  const values: unknown[][] = [];
  const query = async (sql: string, parameters?: readonly unknown[]) => {
    statements.push(sql);
    values.push(parameters ? [...parameters] : []);
    if (sql.includes('FROM "auth_quota_idempotency_keys"')) {
      return { rows: [{ idempotency_key: 'request-1' }] };
    }
    if (sql.includes('FROM "auth_quota_buckets"')) {
      return {
        rows: [{
          bucket_id: record.bucketId,
          identity: record.identity,
          quota_limit: record.limit,
          used: record.used,
          reset_at: record.resetAt,
          updated_at: record.updatedAt,
        }],
      };
    }
    return { rows: [] };
  };
  return {
    statements,
    values,
    query,
    async connect() {
      return { query, release() {} };
    },
  };
}

describe('PostgreSQL quota repository', () => {
  it('rejects malformed pools at construction time', () => {
    expect(() => createPostgresQuotaRepository({} as never)).toThrow('pool is invalid');
  });

  it('reads a defensive quota record inside a committed transaction', async () => {
    const pool = createFakePool();
    const repository = createPostgresQuotaRepository(pool);
    const result = await repository.withTransaction((transaction) => transaction.find(record.bucketId));

    expect(result).toEqual({ ...record, seenIdempotencyKeys: new Set(['request-1']) });
    expect(pool.statements[0]).toBe('BEGIN');
    expect(pool.statements.some((statement) => statement.includes('pg_advisory_xact_lock'))).toBe(true);
    expect(pool.statements.at(-1)).toBe('COMMIT');
  });

  it('writes the bucket and replaces idempotency keys with parameters', async () => {
    const pool = createFakePool();
    const repository = createPostgresQuotaRepository(pool);
    await repository.withTransaction((transaction) => transaction.upsert({
      ...record,
      seenIdempotencyKeys: new Set(['request-1', 'request-2']),
      used: 2,
    }));

    expect(pool.statements.some((statement) => statement.includes('INSERT INTO "auth_quota_buckets"'))).toBe(true);
    expect(pool.statements.some((statement) => statement.includes('DELETE FROM "auth_quota_idempotency_keys"'))).toBe(true);
    expect(pool.statements.some((statement) => statement.includes('INSERT INTO "auth_quota_idempotency_keys"'))).toBe(true);
    expect(pool.values.some((parameters) => parameters.includes('guest:test-device'))).toBe(true);
    expect(pool.statements.at(-1)).toBe('COMMIT');
  });

  it('rolls back all statements when the transaction callback fails', async () => {
    const pool = createFakePool();
    const repository = createPostgresQuotaRepository(pool);
    await expect(repository.withTransaction(async (transaction) => {
      await transaction.upsert(record);
      throw new Error('abort quota transaction');
    })).rejects.toThrow('abort quota transaction');

    expect(pool.statements.at(-1)).toBe('ROLLBACK');
    expect(pool.statements).not.toContain('COMMIT');
  });
});
