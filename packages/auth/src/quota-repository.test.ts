import { describe, expect, it } from 'vitest';
import { createInMemoryQuotaRepository, type QuotaBucketRecord } from './quota-repository';

function record(overrides: Partial<QuotaBucketRecord> = {}): QuotaBucketRecord {
  return {
    bucketId: 'guest:opaque-1',
    identity: 'guest',
    limit: 10,
    used: 1,
    resetAt: '2026-08-11T11:00:00.000Z',
    seenIdempotencyKeys: new Set(['request-1']),
    updatedAt: '2026-08-11T10:00:00.000Z',
    ...overrides,
  };
}

describe('quota repository', () => {
  it('stores defensive copies of records and idempotency keys', async () => {
    const repository = createInMemoryQuotaRepository();
    const keys = new Set(['request-1']);
    await repository.upsert(record({ seenIdempotencyKeys: keys }));
    keys.add('request-2');

    const found = await repository.find('guest:opaque-1');
    expect(found).not.toBeNull();
    expect([...found!.seenIdempotencyKeys]).toEqual(['request-1']);
    expect(found).not.toBe(await repository.find('missing'));
  });

  it('rejects malformed or impossible bucket records', async () => {
    const repository = createInMemoryQuotaRepository();
    const invalidRecords = [
      record({ limit: 0 }),
      record({ used: 11 }),
      record({ resetAt: 'invalid' }),
      record({ seenIdempotencyKeys: new Set(['request-1', 'request-2']) }),
      record({ identity: 'other' as 'guest' }),
    ];

    for (const invalid of invalidRecords) {
      await expect(repository.upsert(invalid)).rejects.toMatchObject({
        name: 'AuthQuotaRepositoryError',
        code: 'invalid-record',
      });
    }
  });

  it('rolls back a failed transaction and serializes concurrent transactions', async () => {
    const repository = createInMemoryQuotaRepository();
    await expect(
      repository.withTransaction(async (transaction) => {
        await transaction.upsert(record());
        throw new Error('rollback');
      }),
    ).rejects.toThrow('rollback');
    await expect(repository.find('guest:opaque-1')).resolves.toBeNull();

    const events: string[] = [];
    const first = repository.withTransaction(async (transaction) => {
      events.push('first-start');
      await new Promise((resolve) => setTimeout(resolve, 5));
      await transaction.upsert(record());
      events.push('first-end');
    });
    const second = repository.withTransaction(async (transaction) => {
      events.push('second-start');
      await transaction.upsert(record({ bucketId: 'guest:opaque-2' }));
      events.push('second-end');
    });
    await Promise.all([first, second]);
    expect(events).toEqual(['first-start', 'first-end', 'second-start', 'second-end']);
  });

  it('rejects an outside write that races a transaction commit', async () => {
    const repository = createInMemoryQuotaRepository();
    await expect(
      repository.withTransaction(async (transaction) => {
        await transaction.upsert(record());
        await repository.upsert(record({ bucketId: 'guest:outside' }));
      }),
    ).rejects.toMatchObject({
      name: 'AuthQuotaRepositoryError',
      code: 'transaction-conflict',
    });
    await expect(repository.find('guest:opaque-1')).resolves.toBeNull();
    await expect(repository.find('guest:outside')).resolves.not.toBeNull();
  });
});
