import { describe, expect, it, vi } from 'vitest';
import type { QuotaResult, QuotaService } from './quota-service';
import {
  consumeChatQuota,
  ChatQuotaBoundaryError,
  type ChatQuotaInput,
} from './chat-quota-boundary';

const now = '2026-08-10T00:00:00.000Z';
const allowedResult: QuotaResult = {
  decision: { status: 'allowed', counted: true, remaining: 9, resetAt: '2026-08-10T01:00:00.000Z' },
  status: {
    identity: 'guest',
    limit: 10,
    used: 1,
    remaining: 9,
    resetAt: '2026-08-10T01:00:00.000Z',
  },
};

function fakeQuotaService(): QuotaService & { consume: ReturnType<typeof vi.fn> } {
  return {
    consume: vi.fn(async () => allowedResult),
    getStatus: vi.fn(),
  } as unknown as QuotaService & { consume: ReturnType<typeof vi.fn> };
}

describe('chat quota boundary', () => {
  it('maps a trusted guest context and forwards the idempotency key exactly once', async () => {
    const quotaService = fakeQuotaService();
    const input: ChatQuotaInput = {
      context: { kind: 'guest', bucketId: 'guest:opaque-1' },
      clientRequestId: 'request-1',
      now,
    };

    await expect(consumeChatQuota(quotaService, input)).resolves.toEqual(allowedResult);
    expect(quotaService.consume).toHaveBeenCalledWith({
      identity: 'guest',
      bucketId: 'guest:opaque-1',
      idempotencyKey: 'request-1',
      now,
    });
  });

  it('maps an account context without accepting an account id from the request body', async () => {
    const quotaService = fakeQuotaService();

    await consumeChatQuota(quotaService, {
      context: { kind: 'account', accountId: 'account-1', sessionId: 'session-1', bucketId: 'account:account-1' },
      clientRequestId: 'request-2',
      now,
    });

    expect(quotaService.consume).toHaveBeenCalledWith({
      identity: 'account',
      bucketId: 'account:account-1',
      idempotencyKey: 'request-2',
      now,
    });
  });

  it('fails closed for malformed contexts and request keys before calling the quota service', async () => {
    const quotaService = fakeQuotaService();
    const malformed = {
      context: { kind: 'account', accountId: '', sessionId: 'session-1', bucketId: 'account:account-1' },
      clientRequestId: 'request-3',
      now,
    } as unknown as ChatQuotaInput;

    await expect(consumeChatQuota(quotaService, malformed)).rejects.toMatchObject({
      code: 'invalid-input',
      operation: 'consume-chat-quota',
    });
    await expect(
      consumeChatQuota(quotaService, {
        context: { kind: 'guest', bucketId: 'guest:opaque-1' },
        clientRequestId: ' ',
        now,
      }),
    ).rejects.toBeInstanceOf(ChatQuotaBoundaryError);
    expect(quotaService.consume).not.toHaveBeenCalled();
  });
});

