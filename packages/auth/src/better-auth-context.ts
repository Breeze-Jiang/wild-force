import type { TrustedAuthContext } from './trusted-context';

/**
 * The smallest Better Auth surface needed at the server boundary. Keeping this
 * structural avoids exposing the provider's inferred generic Auth type to the
 * rest of the project.
 */
export type BetterAuthSessionReader = {
  api: {
    getSession(input: { headers: Headers }): Promise<unknown>;
  };
};

export type BetterAuthContextInput = {
  /** Request headers are read only at this server boundary; URL/body identity is never accepted. */
  headers: Headers;
  /** Server-derived opaque guest bucket key used when no active Cookie Session exists. */
  guestBucketId: string;
  now: string;
};

export type BetterAuthContextErrorCode = 'invalid-input' | 'resolution-failed';

export class BetterAuthContextError extends Error {
  readonly code: BetterAuthContextErrorCode;
  readonly operation = 'resolve-better-auth-context' as const;

  constructor(code: BetterAuthContextErrorCode, message: string) {
    super(message);
    this.name = 'BetterAuthContextError';
    this.code = code;
  }
}

function assertCanonicalNonBlank(value: unknown, field: string): asserts value is string {
  if (typeof value !== 'string' || value.length === 0 || value.trim() !== value) {
    throw new BetterAuthContextError('invalid-input', `${field} must not be blank`);
  }
}

function assertTimestamp(value: unknown): void {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) {
    throw new BetterAuthContextError('invalid-input', 'now must be a valid timestamp');
  }
}

function assertReader(value: unknown): asserts value is BetterAuthSessionReader {
  if (
    !value ||
    typeof value !== 'object' ||
    !('api' in value) ||
    !value.api ||
    typeof value.api !== 'object' ||
    !('getSession' in value.api) ||
    typeof value.api.getSession !== 'function'
  ) {
    throw new BetterAuthContextError('invalid-input', 'Better Auth session reader is invalid');
  }
}

function guestContext(bucketId: string): TrustedAuthContext {
  return { kind: 'guest', bucketId };
}

function onlyCookieHeaders(headers: Headers): Headers {
  const cookie = headers.get('cookie');
  return cookie === null ? new Headers() : new Headers({ cookie });
}

function parseActiveSession(value: unknown): { accountId: string; sessionId: string } | null {
  if (value === null) return null;
  if (!value || typeof value !== 'object') {
    throw new BetterAuthContextError('resolution-failed', 'Better Auth returned an invalid session');
  }
  const candidate = value as {
    session?: { id?: unknown; userId?: unknown };
    user?: { id?: unknown };
  };
  const sessionId = candidate.session?.id;
  const sessionUserId = candidate.session?.userId;
  const userId = candidate.user?.id;
  if (
    typeof sessionId !== 'string' ||
    !sessionId ||
    typeof sessionUserId !== 'string' ||
    !sessionUserId ||
    typeof userId !== 'string' ||
    !userId ||
    sessionUserId !== userId
  ) {
    throw new BetterAuthContextError('resolution-failed', 'Better Auth returned an inconsistent session');
  }
  return { accountId: userId, sessionId };
}

/**
 * Resolve a Request's Cookie Session into the project's trusted context.
 *
 * Missing or forged cookies deliberately become guest. Provider errors and
 * malformed provider responses fail closed as `resolution-failed`, so a
 * database outage cannot silently become an authenticated account or trigger
 * a model call with the wrong authorization state.
 */
export async function resolveBetterAuthContext(
  reader: BetterAuthSessionReader,
  input: BetterAuthContextInput,
  options: { accountBucketId?: (accountId: string) => string } = {},
): Promise<TrustedAuthContext> {
  assertReader(reader);
  if (!input || typeof input !== 'object') {
    throw new BetterAuthContextError('invalid-input', 'context input is invalid');
  }
  if (!(input.headers instanceof Headers)) {
    throw new BetterAuthContextError('invalid-input', 'headers must be a Headers instance');
  }
  assertCanonicalNonBlank(input.guestBucketId, 'guestBucketId');
  assertTimestamp(input.now);

  const cookieHeaders = onlyCookieHeaders(input.headers);
  if (!cookieHeaders.has('cookie')) return guestContext(input.guestBucketId);

  let resolved: unknown;
  try {
    resolved = await reader.api.getSession({ headers: cookieHeaders });
  } catch {
    throw new BetterAuthContextError('resolution-failed', 'Better Auth session resolution failed');
  }

  const active = parseActiveSession(resolved);
  if (!active) return guestContext(input.guestBucketId);

  const accountBucketId = options.accountBucketId ?? ((accountId: string) => `account:${accountId}`);
  let bucketId: string;
  try {
    bucketId = accountBucketId(active.accountId);
  } catch {
    throw new BetterAuthContextError('invalid-input', 'account bucket key is invalid');
  }
  assertCanonicalNonBlank(bucketId, 'accountBucketId');
  return {
    kind: 'account',
    accountId: active.accountId,
    sessionId: active.sessionId,
    bucketId,
  };
}
