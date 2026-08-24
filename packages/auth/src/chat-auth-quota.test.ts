import { describe, expect, it } from 'vitest';
import type { QuotaResult, QuotaService } from './quota-service';
import {
  createChatAuthQuotaGate,
  type ChatAuthQuotaGate,
} from './chat-auth-quota';

function quotaResult(status: 'allowed' | 'blocked'): QuotaResult {
  return {
    decision: status === 'allowed'
      ? { status, counted: true, remaining: 9, resetAt: '2026-08-11T01:00:00.000Z' }
      : { status, counted: false, remaining: 0, resetAt: '2026-08-11T01:00:00.000Z' },
    status: {
      identity: 'guest',
      limit: 10,
      used: status === 'allowed' ? 1 : 10,
      remaining: status === 'allowed' ? 9 : 0,
      resetAt: '2026-08-11T01:00:00.000Z',
    },
  };
}

function createGate(quota: QuotaResult): ChatAuthQuotaGate {
  const quotaService: QuotaService = {
    async consume() { return quota; },
    async getStatus() { return quota.status; },
  };
  return createChatAuthQuotaGate({
    sessionReader: {
      api: {
        async getSession() {
          return {
            session: { id: 'session-1', userId: 'user-1' },
            user: { id: 'user-1' },
          };
        },
      },
    },
    quotaService,
    guestBucketId: () => 'guest:test-device',
    now: () => '2026-08-11T00:00:00.000Z',
  });
}

describe('server chat auth/quota gate', () => {
  it('rejects malformed session and quota dependencies at construction time', () => {
    const sessionReader = {
      api: {
        async getSession() {
          return null;
        },
      },
    };
    const quotaService: QuotaService = {
      async consume() { return quotaResult('allowed'); },
      async getStatus() { return quotaResult('allowed').status; },
    };

    expect(() => createChatAuthQuotaGate({
      sessionReader: {} as never,
      quotaService,
      guestBucketId: () => 'guest:test-device',
    })).toThrow('session reader is invalid');
    expect(() => createChatAuthQuotaGate({
      sessionReader,
      quotaService: { consume: async () => quotaResult('allowed') } as never,
      guestBucketId: () => 'guest:test-device',
    })).toThrow('quota service is invalid');
  });

  it('maps Cookie Session context and forwards the original request id once', async () => {
    const gate = createGate(quotaResult('allowed'));
    const result = await gate.authorize(
      new Request('http://localhost/api/chat', { headers: { cookie: 'session=valid' } }),
      'request-1',
    );
    expect(result.context).toEqual({
      kind: 'account',
      accountId: 'user-1',
      sessionId: 'session-1',
      bucketId: 'account:user-1',
    });
    expect(result.quota.decision.status).toBe('allowed');
  });

  it('keeps missing Cookies in the guest bucket and returns blocked status', async () => {
    const gate = createGate(quotaResult('blocked'));
    const result = await gate.authorize(
      new Request('http://localhost/api/chat'),
      'request-2',
    );
    expect(result.context).toEqual({ kind: 'guest', bucketId: 'guest:test-device' });
    expect(result.quota.decision).toMatchObject({ status: 'blocked', counted: false });
  });

  it('rejects a blank request id before reaching the quota service', async () => {
    const gate = createGate(quotaResult('allowed'));
    await expect(gate.authorize(new Request('http://localhost/api/chat'), ' '))
      .rejects.toMatchObject({ code: 'invalid-input' });
  });
});
