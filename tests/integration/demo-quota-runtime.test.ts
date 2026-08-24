import { beforeEach, describe, expect, it } from 'vitest';
import {
  consumeDemoQuota,
  getDemoQuotaStatus,
  resetDemoQuotaForTest,
} from '../../apps/web/src/features/formal-shell/demo-quota-runtime';

describe('demo quota runtime', () => {
  beforeEach(() => resetDemoQuotaForTest());

  it('uses the guest limit and counts an idempotency key once', () => {
    const first = consumeDemoQuota({ identity: 'guest', idempotencyKey: 'req-1', now: '2026-08-11T10:00:00.000Z' });
    expect(first.decision).toMatchObject({ status: 'allowed', counted: true, remaining: 9 });
    const duplicate = consumeDemoQuota({ identity: 'guest', idempotencyKey: ' req-1 ', now: '2026-08-11T10:01:00.000Z' });
    expect(duplicate.decision).toMatchObject({ status: 'allowed', counted: false, remaining: 9 });
    expect(duplicate.status.resetAt).toBe('2026-08-11T11:00:00.000Z');
  });

  it('blocks a new guest key at ten and exposes recovery time', () => {
    for (let index = 0; index < 10; index += 1) {
      consumeDemoQuota({ identity: 'guest', idempotencyKey: `req-${index}`, now: '2026-08-11T10:00:00.000Z' });
    }
    const blocked = consumeDemoQuota({ identity: 'guest', idempotencyKey: 'req-11', now: '2026-08-11T10:30:00.000Z' });
    expect(blocked.decision).toMatchObject({ status: 'blocked', remaining: 0, resetAt: '2026-08-11T11:00:00.000Z' });
    expect(blocked.status.used).toBe(10);
  });

  it('uses the account daily limit and rolls the demo window after reset', () => {
    const first = consumeDemoQuota({ identity: 'account', idempotencyKey: 'req-1', now: '2026-08-11T10:00:00.000Z' });
    expect(first.status).toMatchObject({ limit: 50, used: 1, remaining: 49, resetAt: '2026-08-12T10:00:00.000Z' });
    const afterReset = getDemoQuotaStatus({ identity: 'account', now: '2026-08-12T10:00:00.001Z' });
    expect(afterReset).toMatchObject({ limit: 50, used: 0, remaining: 50, resetAt: '2026-08-13T10:00:00.001Z' });
  });

  it('fails closed for malformed time and empty keys', () => {
    expect(() => getDemoQuotaStatus({ identity: 'guest', now: 'invalid' })).toThrow('demo quota now must be a valid timestamp');
    expect(() => consumeDemoQuota({ identity: 'guest', idempotencyKey: ' ', now: '2026-08-11T10:00:00.000Z' })).toThrow('idempotencyKey must not be empty');
  });
});
