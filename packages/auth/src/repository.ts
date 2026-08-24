export type AuthRepositoryErrorCode =
  | 'invalid-record'
  | 'account-exists'
  | 'account-not-found'
  | 'session-exists'
  | 'session-not-found'
  | 'transaction-conflict';

export type AuthRepositoryOperation =
  | 'create-account'
  | 'find-account'
  | 'touch-account'
  | 'create-session'
  | 'find-session'
  | 'touch-session'
  | 'revoke-session'
  | 'list-allowlist'
  | 'run-transaction';

export class AuthRepositoryError extends Error {
  readonly code: AuthRepositoryErrorCode;
  readonly operation: AuthRepositoryOperation;

  constructor(code: AuthRepositoryErrorCode, operation: AuthRepositoryOperation, message: string) {
    super(message);
    this.name = 'AuthRepositoryError';
    this.code = code;
    this.operation = operation;
  }
}

export type AccountRecord = {
  id: string;
  normalizedIdentifier: string;
  channel: 'email' | 'phone';
  status: 'active' | 'disabled';
  createdAt: string;
  lastSeenAt: string;
};

export type SessionRecord = {
  id: string;
  accountId: string;
  tokenDigest: string;
  issuedAt: string;
  lastSeenAt: string;
  expiresAt: string;
  absoluteExpiresAt: string;
  revokedAt: string | null;
};

export type AccountRepository = {
  findById(accountId: string): Promise<AccountRecord | null>;
  findByIdentifier(normalizedIdentifier: string): Promise<AccountRecord | null>;
  create(record: AccountRecord): Promise<AccountRecord>;
  touchLastSeen(accountId: string, at: string): Promise<void>;
};

export type SessionRepository = {
  findByToken(tokenDigest: string): Promise<SessionRecord | null>;
  create(record: SessionRecord): Promise<SessionRecord>;
  touchLastSeen(sessionId: string, at: string): Promise<void>;
  revoke(sessionId: string, at: string): Promise<void>;
};

export type AllowlistRepository = {
  listIdentifiers(): Promise<readonly string[]>;
};

export type AuthRepositories = {
  accounts: AccountRepository;
  sessions: SessionRepository;
  allowlist: AllowlistRepository;
  withTransaction<T>(operation: (repositories: AuthRepositoryTransactionView) => Promise<T>): Promise<T>;
};

export type AuthRepositoryTransactionView = Omit<AuthRepositories, 'withTransaction'>;

export type InMemoryAuthRepositoryOptions = {
  allowlistedIdentifiers?: readonly string[];
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^1[3-9]\d{9}$/;

function cloneAccount(record: AccountRecord): AccountRecord {
  return { ...record };
}

function cloneSession(record: SessionRecord): SessionRecord {
  return { ...record };
}

function isTimestamp(value: string): boolean {
  return typeof value === 'string' && Number.isFinite(Date.parse(value));
}

function isNonBlank(value: string): boolean {
  return typeof value === 'string' && value.length > 0 && value.trim() === value;
}

function isNormalizedIdentifier(value: string): boolean {
  return value === value.toLowerCase() && (EMAIL_PATTERN.test(value) || PHONE_PATTERN.test(value));
}

function validateAccount(record: AccountRecord): void {
  const validChannel =
    (record.channel === 'email' && EMAIL_PATTERN.test(record.normalizedIdentifier)) ||
    (record.channel === 'phone' && PHONE_PATTERN.test(record.normalizedIdentifier));
  if (
    !isNonBlank(record.id) ||
    !isNormalizedIdentifier(record.normalizedIdentifier) ||
    !validChannel ||
    !['active', 'disabled'].includes(record.status) ||
    !isTimestamp(record.createdAt) ||
    !isTimestamp(record.lastSeenAt) ||
    Date.parse(record.lastSeenAt) < Date.parse(record.createdAt)
  ) {
    throw new AuthRepositoryError('invalid-record', 'create-account', 'account record is invalid');
  }
}

function validateSession(record: SessionRecord): void {
  const issuedAt = Date.parse(record.issuedAt);
  const lastSeenAt = Date.parse(record.lastSeenAt);
  const expiresAt = Date.parse(record.expiresAt);
  const absoluteExpiresAt = Date.parse(record.absoluteExpiresAt);
  const revokedAt = record.revokedAt === null ? null : Date.parse(record.revokedAt);
  if (
    !isNonBlank(record.id) ||
    !isNonBlank(record.accountId) ||
    !isNonBlank(record.tokenDigest) ||
    !isTimestamp(record.issuedAt) ||
    !isTimestamp(record.lastSeenAt) ||
    !isTimestamp(record.expiresAt) ||
    !isTimestamp(record.absoluteExpiresAt) ||
    (record.revokedAt !== null && !isTimestamp(record.revokedAt)) ||
    lastSeenAt < issuedAt ||
    lastSeenAt > expiresAt ||
    lastSeenAt > absoluteExpiresAt ||
    expiresAt < issuedAt ||
    absoluteExpiresAt < expiresAt ||
    (revokedAt !== null && (revokedAt < issuedAt || revokedAt < lastSeenAt))
  ) {
    throw new AuthRepositoryError('invalid-record', 'create-session', 'session record is invalid');
  }
}

function normalizeAllowlistedIdentifier(value: string): string {
  if (typeof value !== 'string') {
    throw new AuthRepositoryError('invalid-record', 'list-allowlist', 'allowlist identifier is invalid');
  }
  const compact = value.trim().toLowerCase().replace(/[\s()-]/g, '');
  const normalized = compact.startsWith('+86') ? compact.slice(3) : compact;
  if (EMAIL_PATTERN.test(normalized) || PHONE_PATTERN.test(normalized)) return normalized;
  throw new AuthRepositoryError('invalid-record', 'list-allowlist', 'allowlist identifier is invalid');
}

function notFound(code: 'account-not-found' | 'session-not-found', operation: AuthRepositoryOperation): AuthRepositoryError {
  return new AuthRepositoryError(code, operation, `${code.replace('-', ' ')} in in-memory repository`);
}

type InMemoryState = {
  accountById: Map<string, AccountRecord>;
  accountIdByIdentifier: Map<string, string>;
  sessionById: Map<string, SessionRecord>;
  sessionIdByToken: Map<string, string>;
  allowlistedIdentifiers: string[];
};

function cloneState(state: InMemoryState): InMemoryState {
  return {
    accountById: new Map([...state.accountById].map(([id, record]) => [id, cloneAccount(record)])),
    accountIdByIdentifier: new Map(state.accountIdByIdentifier),
    sessionById: new Map([...state.sessionById].map(([id, record]) => [id, cloneSession(record)])),
    sessionIdByToken: new Map(state.sessionIdByToken),
    allowlistedIdentifiers: [...state.allowlistedIdentifiers],
  };
}

function createRepositoryView(
  getState: () => InMemoryState,
  onMutation: () => void,
): AuthRepositoryTransactionView {
  const accounts: AccountRepository = {
    async findById(accountId) {
      const record = getState().accountById.get(accountId);
      return record ? cloneAccount(record) : null;
    },
    async findByIdentifier(normalizedIdentifier) {
      const state = getState();
      const accountId = state.accountIdByIdentifier.get(normalizedIdentifier);
      return accountId ? cloneAccount(state.accountById.get(accountId)!) : null;
    },
    async create(record) {
      validateAccount(record);
      const state = getState();
      if (state.accountById.has(record.id) || state.accountIdByIdentifier.has(record.normalizedIdentifier)) {
        throw new AuthRepositoryError('account-exists', 'create-account', 'account already exists');
      }
      state.accountById.set(record.id, cloneAccount(record));
      state.accountIdByIdentifier.set(record.normalizedIdentifier, record.id);
      onMutation();
      return cloneAccount(record);
    },
    async touchLastSeen(accountId, at) {
      if (!isTimestamp(at)) throw new AuthRepositoryError('invalid-record', 'touch-account', 'account timestamp is invalid');
      const state = getState();
      const record = state.accountById.get(accountId);
      if (!record) throw notFound('account-not-found', 'touch-account');
      if (Date.parse(at) < Date.parse(record.lastSeenAt)) {
        throw new AuthRepositoryError('invalid-record', 'touch-account', 'account last-seen time cannot move backwards');
      }
      record.lastSeenAt = at;
      onMutation();
    },
  };

  const sessions: SessionRepository = {
    async findByToken(tokenDigest) {
      const state = getState();
      const sessionId = state.sessionIdByToken.get(tokenDigest);
      return sessionId ? cloneSession(state.sessionById.get(sessionId)!) : null;
    },
    async create(record) {
      validateSession(record);
      const state = getState();
      if (!state.accountById.has(record.accountId)) {
        throw new AuthRepositoryError('account-not-found', 'create-session', 'account does not exist');
      }
      if (state.sessionById.has(record.id) || state.sessionIdByToken.has(record.tokenDigest)) {
        throw new AuthRepositoryError('session-exists', 'create-session', 'session already exists');
      }
      state.sessionById.set(record.id, cloneSession(record));
      state.sessionIdByToken.set(record.tokenDigest, record.id);
      onMutation();
      return cloneSession(record);
    },
    async touchLastSeen(sessionId, at) {
      if (!isTimestamp(at)) throw new AuthRepositoryError('invalid-record', 'touch-session', 'session timestamp is invalid');
      const state = getState();
      const record = state.sessionById.get(sessionId);
      if (!record) throw notFound('session-not-found', 'touch-session');
      if (record.revokedAt !== null) {
        throw new AuthRepositoryError('invalid-record', 'touch-session', 'revoked session cannot be touched');
      }
      if (Date.parse(at) < Date.parse(record.lastSeenAt)) {
        throw new AuthRepositoryError('invalid-record', 'touch-session', 'session last-seen time cannot move backwards');
      }
      record.lastSeenAt = at;
      onMutation();
    },
    async revoke(sessionId, at) {
      if (!isTimestamp(at)) throw new AuthRepositoryError('invalid-record', 'revoke-session', 'revocation timestamp is invalid');
      const state = getState();
      const record = state.sessionById.get(sessionId);
      if (!record) throw notFound('session-not-found', 'revoke-session');
      if (
        Date.parse(at) < Date.parse(record.lastSeenAt) ||
        (record.revokedAt !== null && Date.parse(at) < Date.parse(record.revokedAt))
      ) {
        throw new AuthRepositoryError('invalid-record', 'revoke-session', 'revocation time cannot move backwards');
      }
      record.revokedAt = at;
      onMutation();
    },
  };

  const allowlist: AllowlistRepository = {
    async listIdentifiers() {
      return [...getState().allowlistedIdentifiers];
    },
  };

  return { accounts, sessions, allowlist };
}

export function createInMemoryAuthRepositories(options: InMemoryAuthRepositoryOptions = {}): AuthRepositories {
  let state: InMemoryState = {
    accountById: new Map(),
    accountIdByIdentifier: new Map(),
    sessionById: new Map(),
    sessionIdByToken: new Map(),
    allowlistedIdentifiers: [
      ...new Set((options.allowlistedIdentifiers ?? []).map(normalizeAllowlistedIdentifier)),
    ],
  };
  let revision = 0;
  let transactionTail = Promise.resolve();

  const repositories = createRepositoryView(
    () => state,
    () => {
      revision += 1;
    },
  );

  async function withTransaction<T>(
    operation: (transaction: AuthRepositoryTransactionView) => Promise<T>,
  ): Promise<T> {
    const previous = transactionTail;
    let release!: () => void;
    transactionTail = new Promise<void>((resolve) => {
      release = resolve;
    });
    await previous;

    const baselineRevision = revision;
    const transactionState = cloneState(state);
    try {
      const result = await operation(createRepositoryView(() => transactionState, () => undefined));
      if (revision !== baselineRevision) {
        throw new AuthRepositoryError(
          'transaction-conflict',
          'run-transaction',
          'transaction base changed during operation',
        );
      }
      state = transactionState;
      revision += 1;
      return result;
    } finally {
      release();
    }
  }

  return { ...repositories, withTransaction };
}
