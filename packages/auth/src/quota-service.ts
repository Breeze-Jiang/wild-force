import { evaluateQuota, type QuotaDecision, type QuotaWindow } from './policy';
import type {
  QuotaBucketRecord,
  QuotaIdentity,
  QuotaRepository,
} from './quota-repository';

const WINDOW_MS: Record<QuotaIdentity, number> = {
  guest: 60 * 60 * 1000,
  account: 24 * 60 * 60 * 1000,
};

const LIMITS: Record<QuotaIdentity, number> = { guest: 10, account: 50 };

export type QuotaStatus = {
  identity: QuotaIdentity;
  limit: number;
  used: number;
  remaining: number;
  resetAt: string;
};

export type QuotaResult = {
  decision: QuotaDecision;
  status: QuotaStatus;
};

export type QuotaConsumeInput = {
  identity: QuotaIdentity;
  bucketId: string;
  idempotencyKey: string;
  now: string;
};

export type QuotaStatusInput = {
  identity: QuotaIdentity;
  bucketId: string;
  now: string;
};

export type QuotaServiceErrorCode = 'invalid-input' | 'bucket-mismatch';

export class QuotaServiceError extends Error {
  readonly code: QuotaServiceErrorCode;
  readonly operation: 'consume' | 'get-status';

  constructor(
    code: QuotaServiceErrorCode,
    operation: 'consume' | 'get-status',
    message: string,
  ) {
    super(message);
    this.name = 'QuotaServiceError';
    this.code = code;
    this.operation = operation;
  }
}

export type QuotaService = {
  consume(input: QuotaConsumeInput): Promise<QuotaResult>;
  getStatus(input: QuotaStatusInput): Promise<QuotaStatus>;
};

function parseNow(value: string, operation: QuotaServiceError['operation']): {
  timestamp: string;
  milliseconds: number;
} {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) {
    throw new QuotaServiceError('invalid-input', operation, 'now must be a valid timestamp');
  }
  const milliseconds = Date.parse(value);
  return { timestamp: new Date(milliseconds).toISOString(), milliseconds };
}

function assertNonBlank(
  value: string,
  field: string,
  operation: QuotaServiceError['operation'],
  requireCanonical = true,
): void {
  if (
    typeof value !== 'string' ||
    value.trim().length === 0 ||
    (requireCanonical && value.trim() !== value)
  ) {
    throw new QuotaServiceError('invalid-input', operation, `${field} must not be blank`);
  }
}

function assertIdentity(value: QuotaIdentity, operation: QuotaServiceError['operation']): void {
  if (value !== 'guest' && value !== 'account') {
    throw new QuotaServiceError('invalid-input', operation, 'identity is invalid');
  }
}

function statusFrom(identity: QuotaIdentity, window: QuotaWindow): QuotaStatus {
  return {
    identity,
    limit: window.limit,
    used: window.used,
    remaining: Math.max(window.limit - window.used, 0),
    resetAt: window.resetAt,
  };
}

function toWindow(record: QuotaBucketRecord): QuotaWindow {
  return {
    subject: record.identity,
    limit: record.limit,
    used: record.used,
    resetAt: record.resetAt,
    seenIdempotencyKeys: record.seenIdempotencyKeys,
  };
}

function createWindow(
  identity: QuotaIdentity,
  bucketId: string,
  now: { timestamp: string; milliseconds: number },
): QuotaBucketRecord {
  return {
    bucketId,
    identity,
    limit: LIMITS[identity],
    used: 0,
    resetAt: new Date(now.milliseconds + WINDOW_MS[identity]).toISOString(),
    seenIdempotencyKeys: new Set(),
    updatedAt: now.timestamp,
  };
}

function activeOrNewWindow(
  current: QuotaBucketRecord | null,
  identity: QuotaIdentity,
  bucketId: string,
  now: { timestamp: string; milliseconds: number },
  operation: QuotaServiceError['operation'],
): QuotaBucketRecord {
  if (current && current.identity !== identity) {
    throw new QuotaServiceError(
      'bucket-mismatch',
      operation,
      'quota bucket identity does not match the trusted actor',
    );
  }
  if (current && Date.parse(current.resetAt) > now.milliseconds) return current;
  return createWindow(identity, bucketId, now);
}

export function createQuotaService(repository: QuotaRepository): QuotaService {
  return {
    async consume(input) {
      const operation = 'consume' as const;
      assertIdentity(input.identity, operation);
      assertNonBlank(input.bucketId, 'bucketId', operation);
      assertNonBlank(input.idempotencyKey, 'idempotencyKey', operation, false);
      const now = parseNow(input.now, operation);
      return repository.withTransaction(async (transaction) => {
        const current = await transaction.find(input.bucketId);
        const windowRecord = activeOrNewWindow(current, input.identity, input.bucketId, now, operation);
        const evaluation = evaluateQuota(toWindow(windowRecord), input.idempotencyKey);
        const nextRecord: QuotaBucketRecord = {
          ...windowRecord,
          ...evaluation.nextWindow,
          bucketId: input.bucketId,
          identity: input.identity,
          updatedAt: now.timestamp,
        };
        await transaction.upsert(nextRecord);
        return {
          decision: evaluation.decision,
          status: statusFrom(input.identity, evaluation.nextWindow),
        };
      });
    },

    async getStatus(input) {
      const operation = 'get-status' as const;
      assertIdentity(input.identity, operation);
      assertNonBlank(input.bucketId, 'bucketId', operation);
      const now = parseNow(input.now, operation);
      return repository.withTransaction(async (transaction) => {
        const current = await transaction.find(input.bucketId);
        const windowRecord = activeOrNewWindow(current, input.identity, input.bucketId, now, operation);
        if (!current || windowRecord !== current) {
          await transaction.upsert(windowRecord);
        }
        return statusFrom(input.identity, toWindow(windowRecord));
      });
    },
  };
}
