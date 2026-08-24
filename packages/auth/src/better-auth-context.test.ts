import { describe, expect, it } from 'vitest';
import { memoryAdapter } from 'better-auth/adapters/memory';
import { createWildForceBetterAuth } from './better-auth-adapter';
import {
  resolveBetterAuthContext,
  type BetterAuthSessionReader,
} from './better-auth-context';

function createMemoryDatabase() {
  return { user: [], session: [], account: [], verification: [] };
}

function createAuth() {
  return createWildForceBetterAuth({
    database: memoryAdapter(createMemoryDatabase()),
    baseURL: 'http://localhost:3000',
    secret: 'test-secret-that-is-long-enough',
    isAllowlisted: async () => true,
  });
}

async function registerAndGetHeaders(auth: ReturnType<typeof createAuth>): Promise<Headers> {
  const response = await auth.handler(
    new Request('http://localhost:3000/api/auth/sign-up/email', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Demo User',
        email: 'demo@wildforce.local',
        password: 'correct horse battery staple',
      }),
    }),
  );
  return new Headers({ cookie: response.headers.get('set-cookie') ?? '' });
}

describe('Better Auth request context adapter', () => {
  it('maps an active Cookie Session to an account context', async () => {
    const auth = createAuth();
    const context = await resolveBetterAuthContext(auth, {
      headers: await registerAndGetHeaders(auth),
      guestBucketId: 'guest:test-device',
      now: '2026-08-11T00:00:00.000Z',
    });

    expect(context.kind).toBe('account');
    if (context.kind === 'account') {
      expect(context.bucketId).toBe(`account:${context.accountId}`);
      expect(context.sessionId).toBeTruthy();
    }
  });

  it('fails closed to guest for missing or forged Cookies', async () => {
    const auth = createAuth();
    await expect(resolveBetterAuthContext(auth, {
      headers: new Headers(),
      guestBucketId: 'guest:test-device',
      now: '2026-08-11T00:00:00.000Z',
    })).resolves.toEqual({ kind: 'guest', bucketId: 'guest:test-device' });
    await expect(resolveBetterAuthContext(auth, {
      headers: new Headers({ cookie: 'better-auth.session_token=forged-token' }),
      guestBucketId: 'guest:test-device',
      now: '2026-08-11T00:00:00.000Z',
    })).resolves.toEqual({ kind: 'guest', bucketId: 'guest:test-device' });
  });

  it('rejects malformed trusted adapter responses and invalid inputs', async () => {
    const reader: BetterAuthSessionReader = {
      api: {
        async getSession() {
          return { session: { id: 'session-1', userId: 'user-1' }, user: { id: 'user-2' } };
        },
      },
    };
    await expect(resolveBetterAuthContext(reader, {
      headers: new Headers({ cookie: 'session=present' }),
      guestBucketId: 'guest:test-device',
      now: '2026-08-11T00:00:00.000Z',
    })).rejects.toMatchObject({
      code: 'resolution-failed',
    });
    await expect(resolveBetterAuthContext(reader, {
      headers: new Headers(),
      guestBucketId: ' guest:test-device',
      now: '2026-08-11T00:00:00.000Z',
    })).rejects.toMatchObject({ code: 'invalid-input' });
  });
});
