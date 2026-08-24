import { describe, expect, it } from 'vitest';
import {
  AuthRepositoryError,
  createInMemoryAuthRepositories,
  type AccountRecord,
  type SessionRecord,
} from './repository';

const account: AccountRecord = {
  id: 'account-1',
  normalizedIdentifier: 'demo@wildforce.local',
  channel: 'email',
  status: 'active',
  createdAt: '2026-08-10T00:00:00.000Z',
  lastSeenAt: '2026-08-10T00:00:00.000Z',
};

const session: SessionRecord = {
  id: 'session-1',
  accountId: account.id,
  tokenDigest: 'digest-1',
  issuedAt: '2026-08-10T00:00:00.000Z',
  lastSeenAt: '2026-08-10T00:00:00.000Z',
  expiresAt: '2026-08-17T00:00:00.000Z',
  absoluteExpiresAt: '2026-09-09T00:00:00.000Z',
  revokedAt: null,
};

describe('provider-neutral auth repositories', () => {
  it('creates and finds accounts, returns null for missing records, and touches last-seen time', async () => {
    const { accounts } = createInMemoryAuthRepositories();
    expect(await accounts.findByIdentifier(account.normalizedIdentifier)).toBeNull();
    const created = await accounts.create(account);
    expect(created).toEqual(account);
    created.status = 'disabled';
    expect(await accounts.findByIdentifier(account.normalizedIdentifier)).toEqual(account);

    await accounts.touchLastSeen(account.id, '2026-08-10T01:00:00.000Z');
    expect(await accounts.findByIdentifier(account.normalizedIdentifier)).toMatchObject({
      id: account.id,
      lastSeenAt: '2026-08-10T01:00:00.000Z',
    });
    await expect(accounts.touchLastSeen(account.id, '2026-08-09T23:00:00.000Z')).rejects.toMatchObject({
      code: 'invalid-record',
      operation: 'touch-account',
    });
  });

  it('rejects duplicate or malformed account records with stable errors', async () => {
    const { accounts } = createInMemoryAuthRepositories();
    await accounts.create(account);
    await expect(accounts.create(account)).rejects.toMatchObject({
      code: 'account-exists',
      operation: 'create-account',
    });
    await expect(
      accounts.create({ ...account, id: '', normalizedIdentifier: 'Not Normalized' }),
    ).rejects.toBeInstanceOf(AuthRepositoryError);
    await expect(
      accounts.create({ ...account, id: 'account-upper', normalizedIdentifier: 'Demo@wildforce.local' }),
    ).rejects.toMatchObject({ code: 'invalid-record', operation: 'create-account' });
  });

  it('creates, finds, touches and revokes sessions without exposing mutable storage', async () => {
    const { accounts, sessions } = createInMemoryAuthRepositories();
    await accounts.create(account);
    expect(await sessions.findByToken('missing')).toBeNull();
    expect(await sessions.create(session)).toEqual(session);
    expect(await sessions.findByToken(session.tokenDigest)).toEqual(session);

    await sessions.touchLastSeen(session.id, '2026-08-10T02:00:00.000Z');
    await sessions.revoke(session.id, '2026-08-10T03:00:00.000Z');
    expect(await sessions.findByToken(session.tokenDigest)).toMatchObject({
      lastSeenAt: '2026-08-10T02:00:00.000Z',
      revokedAt: '2026-08-10T03:00:00.000Z',
    });
    await expect(sessions.touchLastSeen(session.id, '2026-08-10T04:00:00.000Z')).rejects.toMatchObject({
      code: 'invalid-record',
      operation: 'touch-session',
    });
    await expect(sessions.touchLastSeen(session.id, '2026-08-10T01:30:00.000Z')).rejects.toMatchObject({
      code: 'invalid-record',
      operation: 'touch-session',
    });
    await expect(sessions.revoke(session.id, '2026-08-09T23:00:00.000Z')).rejects.toMatchObject({
      code: 'invalid-record',
      operation: 'revoke-session',
    });
  });

  it('rejects sessions for unknown accounts and unknown mutations', async () => {
    const { accounts, sessions } = createInMemoryAuthRepositories();
    await expect(sessions.create(session)).rejects.toMatchObject({
      code: 'account-not-found',
      operation: 'create-session',
    });
    await expect(sessions.touchLastSeen('missing', session.lastSeenAt)).rejects.toMatchObject({
      code: 'session-not-found',
      operation: 'touch-session',
    });
    await expect(sessions.revoke('missing', session.lastSeenAt)).rejects.toMatchObject({
      code: 'session-not-found',
      operation: 'revoke-session',
    });
    await accounts.create(account);
    await expect(
      sessions.create({
        ...session,
        id: 'session-late-last-seen',
        lastSeenAt: '2026-08-18T00:00:00.000Z',
      }),
    ).rejects.toMatchObject({ code: 'invalid-record', operation: 'create-session' });
    await expect(
      sessions.create({
        ...session,
        id: 'session-early-revocation',
        revokedAt: '2026-08-09T23:00:00.000Z',
      }),
    ).rejects.toMatchObject({ code: 'invalid-record', operation: 'create-session' });
  });

  it('returns a defensive allowlist snapshot', async () => {
    const { allowlist } = createInMemoryAuthRepositories({
      allowlistedIdentifiers: ['demo@wildforce.local', '13800138000'],
    });
    const values = await allowlist.listIdentifiers();
    expect(values).toEqual(['demo@wildforce.local', '13800138000']);
    expect(values).not.toBe(await allowlist.listIdentifiers());
  });

  it('normalizes allowlist snapshots and rejects malformed entries', async () => {
    const { allowlist } = createInMemoryAuthRepositories({ allowlistedIdentifiers: [' Demo@WildForce.Local ', '+86 13800138000'] });
    expect(await allowlist.listIdentifiers()).toEqual(['demo@wildforce.local', '13800138000']);
    expect(() => createInMemoryAuthRepositories({ allowlistedIdentifiers: ['not-an-identifier'] })).toThrow(
      'allowlist identifier is invalid',
    );
  });

  it('commits account and session changes atomically through the transaction view', async () => {
    const repositories = createInMemoryAuthRepositories();
    const result = await repositories.withTransaction(async (transaction) => {
      await transaction.accounts.create(account);
      await transaction.sessions.create(session);
      return 'committed';
    });

    expect(result).toBe('committed');
    expect(await repositories.accounts.findByIdentifier(account.normalizedIdentifier)).toEqual(account);
    expect(await repositories.sessions.findByToken(session.tokenDigest)).toEqual(session);
  });

  it('rolls back every transaction write when the operation fails', async () => {
    const repositories = createInMemoryAuthRepositories();
    await expect(
      repositories.withTransaction(async (transaction) => {
        await transaction.accounts.create(account);
        await transaction.sessions.create(session);
        throw new Error('abort transaction');
      }),
    ).rejects.toThrow('abort transaction');

    expect(await repositories.accounts.findByIdentifier(account.normalizedIdentifier)).toBeNull();
    expect(await repositories.sessions.findByToken(session.tokenDigest)).toBeNull();
  });

  it('rejects a transaction commit when an outside write changes the base revision', async () => {
    const repositories = createInMemoryAuthRepositories();
    let releaseTransaction!: () => void;
    const transactionPaused = new Promise<void>((resolve) => {
      releaseTransaction = resolve;
    });
    const transactionResult = repositories.withTransaction(async (transaction) => {
      await transaction.accounts.create(account);
      await transactionPaused;
    });

    await new Promise((resolve) => setTimeout(resolve, 0));
    await repositories.accounts.create({
      ...account,
      id: 'account-outside-transaction',
      normalizedIdentifier: 'outside@wildforce.local',
    });
    releaseTransaction();

    await expect(transactionResult).rejects.toMatchObject({
      code: 'transaction-conflict',
      operation: 'run-transaction',
    });
    expect(await repositories.accounts.findByIdentifier('demo@wildforce.local')).toBeNull();
    expect(await repositories.accounts.findByIdentifier('outside@wildforce.local')).toMatchObject({
      id: 'account-outside-transaction',
    });
  });
});
