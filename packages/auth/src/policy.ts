export type AllowlistDecision =
  | { status: 'allowed'; normalizedIdentifier: string }
  | { status: 'rejected'; reason: 'malformed' }
  | { status: 'rejected'; reason: 'not-whitelisted'; normalizedIdentifier: string };

export type AllowlistInput = {
  identifier: string;
  allowlistedIdentifiers: readonly string[];
};

export type SessionPolicy = {
  idleDays: number;
  absoluteDays: number;
};

export type SessionSnapshot = {
  issuedAt: string;
  lastSeenAt: string;
  revokedAt: string | null;
};

export type QuotaWindow = {
  readonly subject: 'guest' | 'account';
  readonly limit: number;
  readonly used: number;
  readonly resetAt: string;
  readonly seenIdempotencyKeys: ReadonlySet<string>;
};

export type QuotaDecision =
  | { status: 'allowed'; counted: boolean; remaining: number; resetAt: string }
  | { status: 'blocked'; counted: false; remaining: 0; resetAt: string };

export type QuotaEvaluation = {
  decision: QuotaDecision;
  nextWindow: QuotaWindow;
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CHINA_PHONE_PATTERN = /^1[3-9]\d{9}$/;

function isTimestamp(value: string): boolean {
  return typeof value === 'string' && Number.isFinite(Date.parse(value));
}

function cloneQuotaWindow(window: QuotaWindow): QuotaWindow {
  return { ...window, seenIdempotencyKeys: new Set(window.seenIdempotencyKeys) };
}

function normalizeIdentifier(identifier: string): string | null {
  const trimmed = identifier.trim().toLowerCase();
  if (EMAIL_PATTERN.test(trimmed)) return trimmed;

  const compact = trimmed.replace(/[\s()-]/g, '');
  const phone = compact.startsWith('+86') ? compact.slice(3) : compact;
  return CHINA_PHONE_PATTERN.test(phone) ? phone : null;
}

export function evaluateAllowlist(input: AllowlistInput): AllowlistDecision {
  const normalizedIdentifier = normalizeIdentifier(input.identifier);
  if (!normalizedIdentifier) return { status: 'rejected', reason: 'malformed' };

  const allowlisted = new Set(
    input.allowlistedIdentifiers
      .map(normalizeIdentifier)
      .filter((value): value is string => value !== null),
  );
  if (!allowlisted.has(normalizedIdentifier)) {
    return { status: 'rejected', reason: 'not-whitelisted', normalizedIdentifier };
  }
  return { status: 'allowed', normalizedIdentifier };
}

export function isSessionActive(
  session: SessionSnapshot,
  now: Date,
  policy: SessionPolicy,
): boolean {
  if (!Number.isInteger(policy.idleDays) || policy.idleDays <= 0) return false;
  if (!Number.isInteger(policy.absoluteDays) || policy.absoluteDays <= 0) return false;
  if (session.revokedAt !== null) return false;

  const nowMs = now.getTime();
  const issuedMs = Date.parse(session.issuedAt);
  const lastSeenMs = Date.parse(session.lastSeenAt);
  if (![nowMs, issuedMs, lastSeenMs].every(Number.isFinite)) return false;
  if (issuedMs > nowMs || lastSeenMs > nowMs || lastSeenMs < issuedMs) return false;

  const idleLimit = policy.idleDays * 24 * 60 * 60 * 1000;
  const absoluteLimit = policy.absoluteDays * 24 * 60 * 60 * 1000;
  return nowMs - lastSeenMs < idleLimit && nowMs - issuedMs < absoluteLimit;
}

export function evaluateQuota(window: QuotaWindow, idempotencyKey: string): QuotaEvaluation {
  const normalizedKey = idempotencyKey.trim();
  if (!normalizedKey) throw new Error('idempotencyKey must not be empty');
  if (window.subject !== 'guest' && window.subject !== 'account') throw new Error('quota subject is invalid');
  if (!Number.isInteger(window.limit) || window.limit < 0) throw new Error('quota limit must be a non-negative integer');
  if (!Number.isInteger(window.used) || window.used < 0) throw new Error('quota used must be a non-negative integer');
  if (!isTimestamp(window.resetAt)) throw new Error('quota resetAt must be a valid timestamp');
  if (window.seenIdempotencyKeys.size > window.used) throw new Error('seen idempotency keys cannot exceed quota usage');

  const remaining = Math.max(window.limit - window.used, 0);
  if (window.seenIdempotencyKeys.has(normalizedKey)) {
    return {
      decision: { status: 'allowed', counted: false, remaining, resetAt: window.resetAt },
      nextWindow: cloneQuotaWindow(window),
    };
  }
  if (window.used >= window.limit) {
    return {
      decision: { status: 'blocked', counted: false, remaining: 0, resetAt: window.resetAt },
      nextWindow: cloneQuotaWindow(window),
    };
  }
  const nextKeys = new Set(window.seenIdempotencyKeys);
  nextKeys.add(normalizedKey);
  return {
    decision: {
      status: 'allowed',
      counted: true,
      remaining: remaining - 1,
      resetAt: window.resetAt,
    },
    nextWindow: {
      ...window,
      used: window.used + 1,
      seenIdempotencyKeys: nextKeys,
    },
  };
}
