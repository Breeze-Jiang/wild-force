import {
  evaluateAllowlist,
  isSessionActive,
  type SessionPolicy,
} from './policy';
import type {
  AccountRecord,
  AuthRepositories,
  SessionRecord,
} from './repository';

export type AuthServiceErrorCode =
  | 'invalid-input'
  | 'malformed-identifier'
  | 'not-whitelisted'
  | 'account-not-found'
  | 'account-disabled';

export type AuthServiceOperation =
  | 'register-account'
  | 'create-session'
  | 'resolve-session';

export class AuthServiceError extends Error {
  readonly code: AuthServiceErrorCode;
  readonly operation: AuthServiceOperation;

  constructor(code: AuthServiceErrorCode, operation: AuthServiceOperation, message: string) {
    super(message);
    this.name = 'AuthServiceError';
    this.code = code;
    this.operation = operation;
  }
}

export type RegisterAccountInput = {
  accountId: string;
  identifier: string;
  now: string;
};

export type RegisterAccountResult =
  | { status: 'created'; account: AccountRecord }
  | { status: 'existing'; account: AccountRecord };

export type CreateSessionInput = SessionRecord;

export type ResolveSessionInput = {
  tokenDigest: string;
  now: string;
};

export type SessionInactiveReason = 'missing' | 'expired' | 'revoked' | 'account-disabled' | 'policy';

export type ResolveSessionResult =
  | { status: 'active'; session: SessionRecord }
  | { status: 'inactive'; reason: Exclude<SessionInactiveReason, 'missing'> }
  | { status: 'missing' };

export type AuthService = {
  registerAccount(input: RegisterAccountInput): Promise<RegisterAccountResult>;
  createSession(input: CreateSessionInput): Promise<SessionRecord>;
  resolveSession(input: ResolveSessionInput): Promise<ResolveSessionResult>;
};

const DEFAULT_SESSION_POLICY: SessionPolicy = { idleDays: 7, absoluteDays: 30 };

function assertTimestamp(value: unknown, operation: AuthServiceOperation, field: string): void {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) {
    throw new AuthServiceError('invalid-input', operation, `${field} must be a valid timestamp`);
  }
}

function assertNonBlank(value: unknown, operation: AuthServiceOperation, field: string): void {
  if (typeof value !== 'string' || value.trim() !== value || value.length === 0) {
    throw new AuthServiceError('invalid-input', operation, `${field} must not be blank`);
  }
}

function assertIdentifier(value: unknown, operation: AuthServiceOperation): void {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new AuthServiceError('invalid-input', operation, 'identifier must not be blank');
  }
}

function channelFor(normalizedIdentifier: string): AccountRecord['channel'] {
  return normalizedIdentifier.includes('@') ? 'email' : 'phone';
}

function inactiveReason(session: SessionRecord, account: AccountRecord | null, now: string, policy: SessionPolicy): Exclude<SessionInactiveReason, 'missing'> | null {
  if (!account || account.status !== 'active') return 'account-disabled';
  if (session.revokedAt !== null) return 'revoked';
  const nowMs = Date.parse(now);
  if (nowMs >= Date.parse(session.expiresAt) || nowMs >= Date.parse(session.absoluteExpiresAt)) return 'expired';
  if (!isSessionActive({ issuedAt: session.issuedAt, lastSeenAt: session.lastSeenAt, revokedAt: session.revokedAt }, new Date(nowMs), policy)) {
    return 'policy';
  }
  return null;
}

export function createAuthService(
  repositories: AuthRepositories,
  options: { sessionPolicy?: SessionPolicy } = {},
): AuthService {
  const sessionPolicy = options.sessionPolicy ?? DEFAULT_SESSION_POLICY;

  return {
    async registerAccount(input) {
      assertNonBlank(input.accountId, 'register-account', 'accountId');
      assertIdentifier(input.identifier, 'register-account');
      assertTimestamp(input.now, 'register-account', 'now');
      const allowlistedIdentifiers = await repositories.allowlist.listIdentifiers();
      const decision = evaluateAllowlist({
        identifier: input.identifier,
        allowlistedIdentifiers,
      });
      if (decision.status === 'rejected') {
        throw new AuthServiceError(
          decision.reason === 'malformed' ? 'malformed-identifier' : 'not-whitelisted',
          'register-account',
          decision.reason === 'malformed' ? 'identifier is malformed' : 'identifier is not whitelisted',
        );
      }

      return repositories.withTransaction(async (transaction) => {
        const existing = await transaction.accounts.findByIdentifier(decision.normalizedIdentifier);
        if (existing) {
          if (existing.status !== 'active') {
            throw new AuthServiceError('account-disabled', 'register-account', 'account is disabled');
          }
          return { status: 'existing', account: existing };
        }
        const account: AccountRecord = {
          id: input.accountId,
          normalizedIdentifier: decision.normalizedIdentifier,
          channel: channelFor(decision.normalizedIdentifier),
          status: 'active',
          createdAt: input.now,
          lastSeenAt: input.now,
        };
        return { status: 'created', account: await transaction.accounts.create(account) };
      });
    },

    async createSession(input) {
      assertNonBlank(input.id, 'create-session', 'id');
      assertNonBlank(input.accountId, 'create-session', 'accountId');
      assertNonBlank(input.tokenDigest, 'create-session', 'tokenDigest');
      assertTimestamp(input.issuedAt, 'create-session', 'issuedAt');
      assertTimestamp(input.lastSeenAt, 'create-session', 'lastSeenAt');
      assertTimestamp(input.expiresAt, 'create-session', 'expiresAt');
      assertTimestamp(input.absoluteExpiresAt, 'create-session', 'absoluteExpiresAt');
      if (input.revokedAt !== null) assertTimestamp(input.revokedAt, 'create-session', 'revokedAt');
      return repositories.withTransaction(async (transaction) => {
        const account = await transaction.accounts.findById(input.accountId);
        if (!account) throw new AuthServiceError('account-not-found', 'create-session', 'account not found');
        if (account.status !== 'active') throw new AuthServiceError('account-disabled', 'create-session', 'account is disabled');
        return transaction.sessions.create(input);
      });
    },

    async resolveSession(input) {
      assertNonBlank(input.tokenDigest, 'resolve-session', 'tokenDigest');
      assertTimestamp(input.now, 'resolve-session', 'now');
      return repositories.withTransaction(async (transaction) => {
        const session = await transaction.sessions.findByToken(input.tokenDigest);
        if (!session) return { status: 'missing' };
        const account = await transaction.accounts.findById(session.accountId);
        const reason = inactiveReason(session, account, input.now, sessionPolicy);
        if (reason) return { status: 'inactive', reason };
        await transaction.sessions.touchLastSeen(session.id, input.now);
        const refreshed = await transaction.sessions.findByToken(input.tokenDigest);
        if (!refreshed) throw new AuthServiceError('account-not-found', 'resolve-session', 'session disappeared during resolution');
        return { status: 'active', session: refreshed };
      });
    },
  };
}
