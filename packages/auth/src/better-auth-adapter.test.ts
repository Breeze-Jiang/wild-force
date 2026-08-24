import { describe, expect, it } from 'vitest';
import { memoryAdapter } from 'better-auth/adapters/memory';
import { createWildForceBetterAuth, createWildForceBetterAuthHandler } from './better-auth-adapter';

function createMemoryDatabase() {
  return {
    user: [],
    session: [],
    account: [],
    verification: [],
  };
}

function createAuth(allowlisted: string[] = ['demo@wildforce.local']) {
  const database = createMemoryDatabase();
  const auth = createWildForceBetterAuth({
    database: memoryAdapter(database),
    baseURL: 'http://localhost:3000',
    secret: 'test-secret-that-is-long-enough',
    isAllowlisted: async (identifier) => allowlisted.includes(identifier),
  });
  return { auth, database };
}

describe('Better Auth adapter contract', () => {
  it('allows a whitelisted email to register and resolves its Cookie Session', async () => {
    const { auth } = createAuth();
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

    expect(response.status).toBe(200);
    const cookie = response.headers.get('set-cookie');
    expect(cookie).toContain('better-auth.session_token=');

    const session = await auth.api.getSession({
      headers: new Headers({ cookie: cookie ?? '' }),
    });
    expect(session?.user.email).toBe('demo@wildforce.local');
    expect(session?.session.userId).toBe(session?.user.id);
  });

  it('rejects a non-whitelisted email before creating a user', async () => {
    const { auth, database } = createAuth([]);
    const response = await auth.handler(
      new Request('http://localhost:3000/api/auth/sign-up/email', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: 'Blocked User',
          email: 'blocked@wildforce.local',
          password: 'correct horse battery staple',
        }),
      }),
    );

    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(database.user).toHaveLength(0);
  });

  it('fails closed for missing or forged session cookies', async () => {
    const { auth } = createAuth();
    await expect(
      auth.api.getSession({ headers: new Headers() }),
    ).resolves.toBeNull();
    await expect(
      auth.api.getSession({
        headers: new Headers({ cookie: 'better-auth.session_token=forged-token' }),
      }),
    ).resolves.toBeNull();
  });

  it('maps the Better Auth handler to every Next.js HTTP method', async () => {
    const { auth } = createAuth();
    const handler = createWildForceBetterAuthHandler(auth);
    expect(Object.keys(handler).sort()).toEqual(['DELETE', 'GET', 'PATCH', 'POST', 'PUT']);
    const response = await handler.GET(new Request('http://localhost:3000/api/auth/get-session'));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual(null);
  });

  it('does not expose email OTP endpoints without an injected sender', async () => {
    const { auth } = createAuth();
    const response = await auth.handler(
      new Request('http://localhost:3000/api/auth/email-otp/send-verification-otp', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email: 'demo@wildforce.local',
          type: 'sign-in',
        }),
      }),
    );

    expect(response.status).toBe(404);
  });
});
