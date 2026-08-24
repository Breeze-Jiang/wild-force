import type { QuotaResult, QuotaService } from './quota-service';
import type { TrustedAuthContext } from './trusted-context';

export type ChatQuotaInput = {
  context: TrustedAuthContext;
  clientRequestId: string;
  now: string;
};

export type ChatQuotaBoundaryErrorCode = 'invalid-input';

export class ChatQuotaBoundaryError extends Error {
  readonly code: ChatQuotaBoundaryErrorCode;
  readonly operation = 'consume-chat-quota' as const;

  constructor(message: string) {
    super(message);
    this.name = 'ChatQuotaBoundaryError';
    this.code = 'invalid-input';
  }
}

function assertCanonicalNonBlank(value: unknown, field: string): asserts value is string {
  if (typeof value !== 'string' || value.length === 0 || value.trim() !== value) {
    throw new ChatQuotaBoundaryError(`${field} must not be blank`);
  }
}

function assertContext(value: unknown): asserts value is TrustedAuthContext {
  if (!value || typeof value !== 'object') {
    throw new ChatQuotaBoundaryError('context is invalid');
  }
  const context = value as Partial<TrustedAuthContext>;
  if (context.kind !== 'guest' && context.kind !== 'account') {
    throw new ChatQuotaBoundaryError('context kind is invalid');
  }
  assertCanonicalNonBlank(context.bucketId, 'context.bucketId');
  if (context.kind === 'account') {
    assertCanonicalNonBlank(context.accountId, 'context.accountId');
    assertCanonicalNonBlank(context.sessionId, 'context.sessionId');
  }
}

export async function consumeChatQuota(
  quotaService: QuotaService,
  input: ChatQuotaInput,
): Promise<QuotaResult> {
  if (!input || typeof input !== 'object') {
    throw new ChatQuotaBoundaryError('input is invalid');
  }
  assertContext(input.context);
  assertCanonicalNonBlank(input.clientRequestId, 'clientRequestId');
  assertCanonicalNonBlank(input.now, 'now');
  if (!Number.isFinite(Date.parse(input.now))) {
    throw new ChatQuotaBoundaryError('now must be a valid timestamp');
  }

  return quotaService.consume({
    identity: input.context.kind,
    bucketId: input.context.bucketId,
    idempotencyKey: input.clientRequestId,
    now: input.now,
  });
}
