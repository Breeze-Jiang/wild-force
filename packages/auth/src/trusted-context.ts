import { AuthServiceError, type AuthService } from './service';

export type TrustedAuthContext =
  | {
      kind: 'guest';
      bucketId: string;
    }
  | {
      kind: 'account';
      accountId: string;
      sessionId: string;
      bucketId: string;
    };

export type TrustedAuthContextInput = {
  /** A server-adapter token digest; never a raw cookie, URL value or body field. */
  tokenDigest: string | null;
  /** A server-derived opaque guest bucket key. */
  guestBucketId: string;
  now: string;
};

export type TrustedAuthContextErrorCode = 'invalid-input' | 'resolution-failed';

export class TrustedAuthContextError extends Error {
  readonly code: TrustedAuthContextErrorCode;
  readonly operation = 'resolve-context' as const;

  constructor(code: TrustedAuthContextErrorCode, message: string) {
    super(message);
    this.name = 'TrustedAuthContextError';
    this.code = code;
  }
}

export type TrustedAuthContextResolver = {
  resolve(input: TrustedAuthContextInput): Promise<TrustedAuthContext>;
};

export type TrustedAuthContextOptions = {
  accountBucketId?: (accountId: string) => string;
};

function assertCanonicalNonBlank(value: unknown, field: string): asserts value is string {
  if (typeof value !== 'string' || value.length === 0 || value.trim() !== value) {
    throw new TrustedAuthContextError('invalid-input', `${field} must not be blank`);
  }
}

function assertTimestamp(value: unknown): void {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) {
    throw new TrustedAuthContextError('invalid-input', 'now must be a valid timestamp');
  }
}

function defaultAccountBucketId(accountId: string): string {
  return `account:${accountId}`;
}

function guestContext(bucketId: string): TrustedAuthContext {
  return { kind: 'guest', bucketId };
}

export function createTrustedAuthContextResolver(
  authService: AuthService,
  options: TrustedAuthContextOptions = {},
): TrustedAuthContextResolver {
  const accountBucketId = options.accountBucketId ?? defaultAccountBucketId;

  return {
    async resolve(input) {
      if (!input || typeof input !== 'object') {
        throw new TrustedAuthContextError('invalid-input', 'context input is invalid');
      }
      assertCanonicalNonBlank(input.guestBucketId, 'guestBucketId');
      assertTimestamp(input.now);

      if (
        input.tokenDigest === null ||
        typeof input.tokenDigest !== 'string' ||
        input.tokenDigest.length === 0 ||
        input.tokenDigest.trim() !== input.tokenDigest
      ) {
        return guestContext(input.guestBucketId);
      }

      let resolution;
      try {
        resolution = await authService.resolveSession({
          tokenDigest: input.tokenDigest,
          now: new Date(Date.parse(input.now)).toISOString(),
        });
      } catch (error) {
        if (error instanceof AuthServiceError && error.code === 'invalid-input') {
          return guestContext(input.guestBucketId);
        }
        throw new TrustedAuthContextError('resolution-failed', 'trusted session resolution failed');
      }

      if (resolution.status !== 'active') return guestContext(input.guestBucketId);

      const accountId = resolution.session.accountId;
      const sessionId = resolution.session.id;
      let bucketId: string;
      try {
        bucketId = accountBucketId(accountId);
      } catch {
        throw new TrustedAuthContextError('invalid-input', 'account bucket key is invalid');
      }
      assertCanonicalNonBlank(bucketId, 'accountBucketId');

      return { kind: 'account', accountId, sessionId, bucketId };
    },
  };
}
