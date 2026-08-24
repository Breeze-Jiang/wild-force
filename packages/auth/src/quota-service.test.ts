import { describe, expect, it } from 'vitest';
import { createInMemoryQuotaRepository } from './quota-repository';
import { createQuotaService } from './quota-service';

describe('quota service', () => {
  it('enforces the guest hourly window and exposes the reset time', async () => {
    const service = createQuotaService(createInMemoryQuotaRepository());
    const now = '2026-08-11T10:00:00.000Z';

    const results = await Promise.all(
      Array.from({ length: 11 }, (_, index) =>
        service.consume({
          identity: 'guest',
          bucketId: 'guest:opaque-1',
          idempotencyKey: `request-${index + 1}`,
          now,
        }),
      ),
    );

    expect(results.filter((result) => result.decision.status === 'allowed')).toHaveLength(10);
    expect(results.filter((result) => result.decision.status === 'blocked')).toHaveLength(1);
    expect(results.at(-1)?.status).toMatchObject({
      identity: 'guest',
      limit: 10,
      used: 10,
      remaining: 0,
      resetAt: '2026-08-11T11:00:00.000Z',
    });
  });

  it('counts the same idempotency key once and rolls the account window after reset', async () => {
    const service = createQuotaService(createInMemoryQuotaRepository());
    const first = await service.consume({
      identity: 'account',
      bucketId: 'account:acct-1',
      idempotencyKey: 'request-1',
      now: '2026-08-11T10:00:00.000Z',
    });
    const duplicate = await service.consume({
      identity: 'account',
      bucketId: 'account:acct-1',
      idempotencyKey: ' request-1 ',
      now: '2026-08-11T10:01:00.000Z',
    });
    expect(first.status).toMatchObject({ limit: 50, used: 1, remaining: 49 });
    expect(duplicate.decision).toMatchObject({ status: 'allowed', counted: false, remaining: 49 });

    const status = await service.getStatus({
      identity: 'account',
      bucketId: 'account:acct-1',
      now: '2026-08-12T10:00:00.001Z',
    });
    expect(status).toMatchObject({
      limit: 50,
      used: 0,
      remaining: 50,
      resetAt: '2026-08-13T10:00:00.001Z',
    });
  });

  it('fails closed for untrusted bucket input and identity mismatch', async () => {
    const repository = createInMemoryQuotaRepository();
    const service = createQuotaService(repository);
    await expect(
      service.consume({
        identity: 'guest',
        bucketId: ' ',
        idempotencyKey: 'request-1',
        now: '2026-08-11T10:00:00.000Z',
      }),
    ).rejects.toMatchObject({ code: 'invalid-input' });

    await service.getStatus({
      identity: 'guest',
      bucketId: 'shared:opaque-1',
      now: '2026-08-11T10:00:00.000Z',
    });
    await expect(
      service.consume({
        identity: 'account',
        bucketId: 'shared:opaque-1',
        idempotencyKey: 'request-1',
        now: '2026-08-11T10:00:00.000Z',
      }),
    ).rejects.toMatchObject({ code: 'bucket-mismatch' });
  });

  it('returns an empty status for a new bucket without consuming quota', async () => {
    const service = createQuotaService(createInMemoryQuotaRepository());
    await expect(
      service.getStatus({
        identity: 'guest',
        bucketId: 'guest:opaque-2',
        now: '2026-08-11T10:00:00.000Z',
      }),
    ).resolves.toMatchObject({ limit: 10, used: 0, remaining: 10 });
  });
});
