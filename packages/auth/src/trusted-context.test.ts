import { describe, expect, it } from 'vitest';
import { createAuthService, type AuthService } from './service';
import { createInMemoryAuthRepositories, type SessionRecord } from './repository';
import {
  createTrustedAuthContextResolver,
} from './trusted-context';

const issuedAt = '2026-08-10T00:00:00.000Z';
const session: SessionRecord = {
  id: 'session-1',
  accountId: 'account-1',
  tokenDigest: 'digest-1',
  issuedAt,
  lastSeenAt: issuedAt,
  expiresAt: '2026-08-17T00:00:00.000Z',
  absoluteExpiresAt: '2026-09-09T00:00:00.000Z',
  revokedAt: null,
};

async function createFixture(): Promise<AuthService> {
  const repositories = createInMemoryAuthRepositories({
    allowlistedIdentifiers: ['demo@wildforce.local'],
  });
  const service = createAuthService(repositories);
  await service.registerAccount({
    accountId: 'account-1',
    identifier: 'demo@wildforce.local',
    now: issuedAt,
  });
  await service.createSession(session);
  return service;
}

describe('trusted auth context resolver', () => {
  it('maps a missing token to a bounded guest context', async () => {
    const resolver = createTrustedAuthContextResolver(createAuthService(createInMemoryAuthRepositories()));

    await expect(
      resolver.resolve({ tokenDigest: null, guestBucketId: 'guest:opaque-1', now: issuedAt }),
    ).resolves.toEqual({
      kind: 'guest',
      bucketId: 'guest:opaque-1',
    });
  });

  it('maps an active session to an account context without trusting client identity', async () => {
    const resolver = createTrustedAuthContextResolver(await createFixture(), {
      accountBucketId: (accountId) => `account:${accountId}`,
    });

    await expect(
      resolver.resolve({ tokenDigest: session.tokenDigest, guestBucketId: 'guest:opaque-1', now: issuedAt }),
    ).resolves.toEqual({
      kind: 'account',
      accountId: 'account-1',
      sessionId: 'session-1',
      bucketId: 'account:account-1',
    });
  });

  it('fails closed to guest for missing, malformed, expired or revoked sessions', async () => {
    const resolver = createTrustedAuthContextResolver(createAuthService(createInMemoryAuthRepositories()));

    await expect(
      resolver.resolve({ tokenDigest: 'unknown', guestBucketId: 'guest:opaque-1', now: issuedAt }),
    ).resolves.toMatchObject({ kind: 'guest', bucketId: 'guest:opaque-1' });
    await expect(
      resolver.resolve({ tokenDigest: '   ', guestBucketId: 'guest:opaque-1', now: issuedAt }),
    ).resolves.toMatchObject({ kind: 'guest', bucketId: 'guest:opaque-1' });
    await expect(
      resolver.resolve({
        tokenDigest: 42 as unknown as string,
        guestBucketId: 'guest:opaque-1',
        now: issuedAt,
      }),
    ).resolves.toMatchObject({ kind: 'guest', bucketId: 'guest:opaque-1' });

    const expiredRepositories = createInMemoryAuthRepositories({
      allowlistedIdentifiers: ['demo@wildforce.local'],
    });
    const expiredService = createAuthService(expiredRepositories);
    await expiredService.registerAccount({ accountId: 'account-1', identifier: 'demo@wildforce.local', now: issuedAt });
    await expiredService.createSession({ ...session, expiresAt: '2026-08-10T00:30:00.000Z' });
    const expiredResolver = createTrustedAuthContextResolver(expiredService);
    await expect(
      expiredResolver.resolve({
        tokenDigest: session.tokenDigest,
        guestBucketId: 'guest:opaque-1',
        now: '2026-08-10T01:00:00.000Z',
      }),
    ).resolves.toMatchObject({ kind: 'guest' });

    const revokedRepositories = createInMemoryAuthRepositories({
      allowlistedIdentifiers: ['demo@wildforce.local'],
    });
    const revokedService = createAuthService(revokedRepositories);
    await revokedService.registerAccount({ accountId: 'account-1', identifier: 'demo@wildforce.local', now: issuedAt });
    await revokedService.createSession({ ...session, revokedAt: '2026-08-10T00:30:00.000Z' });
    const revokedResolver = createTrustedAuthContextResolver(revokedService);
    await expect(
      revokedResolver.resolve({
        tokenDigest: session.tokenDigest,
        guestBucketId: 'guest:opaque-1',
        now: '2026-08-10T01:00:00.000Z',
      }),
    ).resolves.toMatchObject({ kind: 'guest' });
  });

  it('rejects invalid adapter inputs before any auth lookup', async () => {
    const resolver = createTrustedAuthContextResolver(createAuthService(createInMemoryAuthRepositories()), {
      accountBucketId: () => '   ',
    });

    await expect(
      resolver.resolve({ tokenDigest: null, guestBucketId: ' ', now: issuedAt }),
    ).rejects.toMatchObject({
      code: 'invalid-input',
      operation: 'resolve-context',
    });
    await expect(
      resolver.resolve({ tokenDigest: null, guestBucketId: 'guest:opaque-1', now: 'invalid' }),
    ).rejects.toMatchObject({ code: 'invalid-input', operation: 'resolve-context' });
  });

  it('rejects an invalid account bucket key instead of granting account quota', async () => {
    const resolver = createTrustedAuthContextResolver(await createFixture(), {
      accountBucketId: () => ' account:account-1',
    });

    await expect(
      resolver.resolve({ tokenDigest: session.tokenDigest, guestBucketId: 'guest:opaque-1', now: issuedAt }),
    ).rejects.toMatchObject({ code: 'invalid-input', operation: 'resolve-context' });
  });
});
