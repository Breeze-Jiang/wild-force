import { afterEach, describe, expect, it } from 'vitest';
import {
  createAuthRuntime,
  createAllowlistResolver,
  handleAuthRequest,
  type AuthRuntime,
  parseAuthRuntimeConfig,
} from './auth-runtime';

const validEnv = {
  DATABASE_URL: 'postgresql://user:password@localhost:5432/wild_force_auth',
  DATABASE_SSL_MODE: 'disable',
  DATABASE_POOL_MAX: '2',
  AUTH_SECRET: 'a-local-secret-that-is-long-enough',
  AUTH_BASE_URL: 'http://localhost:3000',
};

let activeRuntime: AuthRuntime | undefined;

afterEach(async () => {
  await activeRuntime?.close();
  activeRuntime = undefined;
});

describe('auth runtime preflight', () => {
  it('fails closed without a database URL', () => {
    expect(parseAuthRuntimeConfig({})).toEqual({
      status: 'disabled',
      reason: 'missing-database-url',
    });
  });

  it('keeps the formal browser-test server on the offline demo path', () => {
    expect(parseAuthRuntimeConfig({ ...validEnv, APP_ENV: 'test' })).toEqual({
      status: 'disabled',
      reason: 'missing-database-url',
    });
  });

  it('rejects placeholder database URLs without creating a runtime', () => {
    expect(
      parseAuthRuntimeConfig({
        ...validEnv,
        DATABASE_URL: 'postgresql://user:password@localhost:5432/<CHANGE_ME>',
      }),
    ).toEqual({ status: 'disabled', reason: 'placeholder-database-url' });
  });

  it('rejects missing or short authentication secrets', () => {
    expect(
      parseAuthRuntimeConfig({ ...validEnv, AUTH_SECRET: '' }),
    ).toEqual({ status: 'disabled', reason: 'missing-auth-secret' });
    expect(
      parseAuthRuntimeConfig({ ...validEnv, AUTH_SECRET: 'short' }),
    ).toEqual({ status: 'disabled', reason: 'invalid-auth-secret' });
  });

  it('creates a ready local runtime without opening a database connection', async () => {
    activeRuntime = createAuthRuntime(validEnv);
    expect(activeRuntime.status).toBe('ready');
    if (activeRuntime.status === 'ready') {
      expect(Object.keys(activeRuntime.handler).sort()).toEqual([
        'DELETE',
        'GET',
        'PATCH',
        'POST',
        'PUT',
      ]);
      expect(typeof activeRuntime.sessionReader.api.getSession).toBe('function');
      expect(typeof activeRuntime.historyService.list).toBe('function');
      expect(typeof activeRuntime.quotaService.consume).toBe('function');
      await expect(
        handleAuthRequest(
          new Request('http://localhost:3000/api/auth/get-session'),
          'GET',
          activeRuntime,
        ),
      ).resolves.toMatchObject({ status: 200 });
    }
  });

  it('queries the allowlist with a parameter instead of interpolating the identifier', async () => {
    const calls: Array<{ sql: string; values: readonly unknown[] }> = [];
    const resolver = createAllowlistResolver(async (sql, values) => {
      calls.push({ sql, values });
      return { rows: [{ allowed: true }] };
    });

    await expect(resolver("demo@wildforce.local' or true --")).resolves.toBe(true);
    expect(calls).toEqual([
      {
        sql: "select 1 from auth_allowlist where normalized_identifier = $1 and status = 'active' limit 1",
        values: ["demo@wildforce.local' or true --"],
      },
    ]);
  });

  it('returns a safe unavailable response without exposing configuration details', async () => {
    const response = await handleAuthRequest(
      new Request('http://localhost:3000/api/auth/get-session'),
      'GET',
      {
        status: 'disabled',
        reason: 'missing-auth-secret',
        close: async () => undefined,
      },
    );

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({
      error: 'AUTH_UNAVAILABLE',
      message: '认证服务暂不可用。',
    });
  });
});
