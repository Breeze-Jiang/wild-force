import { describe, expect, it } from 'vitest';
import { createAuthService, AuthServiceError } from './service';
import { createInMemoryAuthRepositories, type AccountRecord, type SessionRecord } from './repository';

const now = '2026-08-10T00:00:00.000Z';
const session: SessionRecord = {
  id: 'session-1',
  accountId: 'account-1',
  tokenDigest: 'digest-1',
  issuedAt: now,
  lastSeenAt: now,
  expiresAt: '2026-08-17T00:00:00.000Z',
  absoluteExpiresAt: '2026-09-09T00:00:00.000Z',
  revokedAt: null,
};

describe('provider-neutral auth service', () => {
  it('creates an allowlisted account and is idempotent for the same identifier', async () => {
    const repositories = createInMemoryAuthRepositories({
      allowlistedIdentifiers: ['demo@wildforce.local'],
    });
    const service = createAuthService(repositories);

    const created = await service.registerAccount({
      accountId: 'account-1',
      identifier: ' Demo@WildForce.Local ',
      now,
    });
    const existing = await service.registerAccount({
      accountId: 'account-ignored',
      identifier: 'demo@wildforce.local',
      now,
    });

    expect(created.status).toBe('created');
    expect(created.account).toMatchObject({
      id: 'account-1',
      normalizedIdentifier: 'demo@wildforce.local',
      channel: 'email',
      status: 'active',
    });
    expect(existing).toEqual({ status: 'existing', account: created.account });
  });

  it('fails closed for malformed and non-whitelisted registration without writing records', async () => {
    const repositories = createInMemoryAuthRepositories({
      allowlistedIdentifiers: ['demo@wildforce.local'],
    });
    const service = createAuthService(repositories);

    await expect(
      service.registerAccount({ accountId: 'bad', identifier: 'not-an-identifier', now }),
    ).rejects.toMatchObject({
      code: 'malformed-identifier',
      operation: 'register-account',
    });
    await expect(
      service.registerAccount({ accountId: 'not-allowed', identifier: 'new@wildforce.local', now }),
    ).rejects.toMatchObject({
      code: 'not-whitelisted',
      operation: 'register-account',
    });
    expect(await repositories.accounts.findByIdentifier('new@wildforce.local')).toBeNull();
  });

  it('creates and resolves an active session, touching last-seen time', async () => {
    const repositories = createInMemoryAuthRepositories({
      allowlistedIdentifiers: ['demo@wildforce.local'],
    });
    const service = createAuthService(repositories);
    await service.registerAccount({ accountId: 'account-1', identifier: 'demo@wildforce.local', now });

    await expect(service.createSession(session)).resolves.toEqual(session);
    await expect(
      service.resolveSession({ tokenDigest: session.tokenDigest, now: '2026-08-10T01:00:00.000Z' }),
    ).resolves.toMatchObject({
      status: 'active',
      session: { lastSeenAt: '2026-08-10T01:00:00.000Z' },
    });
  });

  it('does not create sessions for disabled accounts and treats expired sessions as inactive', async () => {
    const repositories = createInMemoryAuthRepositories({
      allowlistedIdentifiers: ['demo@wildforce.local'],
    });
    const service = createAuthService(repositories);
    const account: AccountRecord = {
      id: 'account-1',
      normalizedIdentifier: 'demo@wildforce.local',
      channel: 'email',
      status: 'disabled',
      createdAt: now,
      lastSeenAt: now,
    };
    await repositories.accounts.create(account);
    await expect(service.createSession(session)).rejects.toMatchObject({
      code: 'account-disabled',
      operation: 'create-session',
    });

    const activeRepositories = createInMemoryAuthRepositories({
      allowlistedIdentifiers: ['demo@wildforce.local'],
    });
    const activeService = createAuthService(activeRepositories);
    await activeService.registerAccount({ accountId: 'account-1', identifier: 'demo@wildforce.local', now });
    await activeRepositories.sessions.create({
      ...session,
      expiresAt: '2026-08-10T00:30:00.000Z',
    });
    await expect(
      activeService.resolveSession({ tokenDigest: session.tokenDigest, now: '2026-08-10T01:00:00.000Z' }),
    ).resolves.toEqual({ status: 'inactive', reason: 'expired' });
  });

  it('returns missing for unknown tokens and never exposes service internals', async () => {
    const service = createAuthService(createInMemoryAuthRepositories());
    await expect(
      service.registerAccount({
        accountId: 'account-invalid',
        identifier: null as unknown as string,
        now,
      }),
    ).rejects.toMatchObject({
      code: 'invalid-input',
      operation: 'register-account',
    });
    await expect(
      service.createSession({ ...session, expiresAt: 'invalid' }),
    ).rejects.toMatchObject({
      code: 'invalid-input',
      operation: 'create-session',
    });
    await expect(
      service.resolveSession({ tokenDigest: 'missing', now }),
    ).resolves.toEqual({ status: 'missing' });
    expect(AuthServiceError).toBeDefined();
  });
});
