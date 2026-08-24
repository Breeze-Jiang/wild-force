import { describe, expect, it, vi } from 'vitest';
import {
  getAuthEndpoint,
  probeAuthRuntime,
  signOutAuthSession,
  submitEmailPasswordAuth,
} from './auth-client';

function response(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('same-origin Better Auth client', () => {
  it('probes runtime availability through the same-origin session endpoint', async () => {
    const unavailableFetch = vi.fn<typeof fetch>(async () =>
      response(503, { error: 'AUTH_UNAVAILABLE' }),
    );
    const availableFetch = vi.fn<typeof fetch>(async () => response(200, null));
    const generic503Fetch = vi.fn<typeof fetch>(async () => response(503, { error: 'TEMPORARY' }));
    const unauthorizedMarkerFetch = vi.fn<typeof fetch>(async () =>
      response(401, { error: 'AUTH_UNAVAILABLE' }),
    );

    await expect(probeAuthRuntime(unavailableFetch)).resolves.toEqual({
      available: false,
      code: 'unavailable',
    });
    await expect(probeAuthRuntime(availableFetch)).resolves.toEqual({ available: true });
    await expect(probeAuthRuntime(generic503Fetch)).resolves.toEqual({
      available: false,
      code: 'server-error',
    });
    await expect(probeAuthRuntime(unauthorizedMarkerFetch)).resolves.toEqual({
      available: false,
      code: 'server-error',
    });
    expect(unavailableFetch).toHaveBeenCalledWith(
      '/api/auth/get-session',
      expect.objectContaining({ credentials: 'same-origin', cache: 'no-store' }),
    );
  });

  it('selects the sign-in endpoint and sends only the email/password payload', async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => response(200, {}));

    await expect(
      submitEmailPasswordAuth({
        intent: 'login',
        email: 'demo@example.com',
        password: 'secret123',
        fetchImpl,
      }),
    ).resolves.toEqual({ ok: true });
    expect(getAuthEndpoint('login')).toBe('/api/auth/sign-in/email');
    expect(fetchImpl).toHaveBeenCalledWith(
      '/api/auth/sign-in/email',
      expect.objectContaining({
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'demo@example.com', password: 'secret123' }),
      }),
    );
  });

  it('selects the allowlisted registration endpoint', async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => response(200, {}));

    await expect(
      submitEmailPasswordAuth({
        intent: 'register',
        email: 'new@example.com',
        password: 'secret123',
        fetchImpl,
      }),
    ).resolves.toEqual({ ok: true });
    expect(getAuthEndpoint('register')).toBe('/api/auth/sign-up/email');
    expect(fetchImpl.mock.calls[0]?.[0]).toBe('/api/auth/sign-up/email');
    expect(JSON.parse(String(fetchImpl.mock.calls[0]?.[1]?.body))).toEqual({
      email: 'new@example.com',
      password: 'secret123',
      name: '野性力量用户',
    });
  });

  it('maps the explicit unavailable response without exposing provider details', async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      response(503, {
        error: 'AUTH_UNAVAILABLE',
        message: 'database connection string should not be exposed',
      }),
    );

    await expect(
      submitEmailPasswordAuth({
        intent: 'login',
        email: 'demo@example.com',
        password: 'secret123',
        fetchImpl,
      }),
    ).resolves.toEqual({
      ok: false,
      code: 'unavailable',
      message: '本地认证服务尚未配置。',
    });
  });

  it('does not treat an incomplete unavailable marker as a demo fallback signal', async () => {
    const generic503Fetch = vi.fn<typeof fetch>(async () => response(503, { error: 'TEMPORARY' }));
    const unauthorizedMarkerFetch = vi.fn<typeof fetch>(async () =>
      response(401, { error: 'AUTH_UNAVAILABLE' }),
    );

    await expect(
      submitEmailPasswordAuth({
        intent: 'login',
        email: 'demo@example.com',
        password: 'secret123',
        fetchImpl: generic503Fetch,
      }),
    ).resolves.toEqual({
      ok: false,
      code: 'server-error',
      message: '认证服务暂时不可用，请稍后重试。',
    });
    await expect(
      submitEmailPasswordAuth({
        intent: 'login',
        email: 'demo@example.com',
        password: 'secret123',
        fetchImpl: unauthorizedMarkerFetch,
      }),
    ).resolves.toEqual({
      ok: false,
      code: 'invalid-credentials',
      message: '账号或密码不正确。',
    });
  });

  it('keeps credential and whitelist failures on the login surface', async () => {
    const loginFetch = vi.fn<typeof fetch>(async () => response(401, {}));
    const registerFetch = vi.fn<typeof fetch>(async () => response(403, {}));
    const markedRegisterFetch = vi.fn<typeof fetch>(async () =>
      response(403, { error: 'AUTH_UNAVAILABLE' }),
    );

    await expect(
      submitEmailPasswordAuth({
        intent: 'login',
        email: 'demo@example.com',
        password: 'wrong-password',
        fetchImpl: loginFetch,
      }),
    ).resolves.toEqual({
      ok: false,
      code: 'invalid-credentials',
      message: '账号或密码不正确。',
    });
    await expect(
      submitEmailPasswordAuth({
        intent: 'register',
        email: 'blocked@example.com',
        password: 'secret123',
        fetchImpl: registerFetch,
      }),
    ).resolves.toEqual({
      ok: false,
      code: 'not-allowlisted',
      message: '该账号尚未获得内测资格，请联系管理员。',
    });
    await expect(
      submitEmailPasswordAuth({
        intent: 'register',
        email: 'blocked@example.com',
        password: 'secret123',
        fetchImpl: markedRegisterFetch,
      }),
    ).resolves.toEqual({
      ok: false,
      code: 'not-allowlisted',
      message: '该账号尚未获得内测资格，请联系管理员。',
    });
  });

  it('normalizes generic failures and network rejection to a safe server error', async () => {
    const serverFetch = vi.fn<typeof fetch>(async () => response(500, { message: 'SQL detail' }));
    const malformedFetch = vi.fn<typeof fetch>(async () =>
      new Response('{', {
        status: 500,
        headers: { 'content-type': 'application/json' },
      }),
    );
    const networkFetch = vi.fn<typeof fetch>(async () => {
      throw new Error('socket detail');
    });

    await expect(
      submitEmailPasswordAuth({
        intent: 'login',
        email: 'demo@example.com',
        password: 'secret123',
        fetchImpl: serverFetch,
      }),
    ).resolves.toEqual({
      ok: false,
      code: 'server-error',
      message: '认证服务暂时不可用，请稍后重试。',
    });
    await expect(
      submitEmailPasswordAuth({
        intent: 'login',
        email: 'demo@example.com',
        password: 'secret123',
        fetchImpl: malformedFetch,
      }),
    ).resolves.toEqual({
      ok: false,
      code: 'server-error',
      message: '认证服务暂时不可用，请稍后重试。',
    });
    await expect(
      submitEmailPasswordAuth({
        intent: 'login',
        email: 'demo@example.com',
        password: 'secret123',
        fetchImpl: networkFetch,
      }),
    ).resolves.toEqual({
      ok: false,
      code: 'server-error',
      message: '认证服务连接失败，请稍后重试。',
    });
  });

  it('signs out through the same-origin endpoint and keeps failure semantics explicit', async () => {
    const successFetch = vi.fn<typeof fetch>(async () => response(200, {}));
    const unavailableFetch = vi.fn<typeof fetch>(async () =>
      response(503, { error: 'AUTH_UNAVAILABLE' }),
    );
    const failedFetch = vi.fn<typeof fetch>(async () => response(500, { error: 'TEMPORARY' }));
    const unauthorizedMarkerFetch = vi.fn<typeof fetch>(async () =>
      response(401, { error: 'AUTH_UNAVAILABLE' }),
    );

    await expect(signOutAuthSession({ fetchImpl: successFetch })).resolves.toEqual({ ok: true });
    await expect(signOutAuthSession({ fetchImpl: unavailableFetch })).resolves.toEqual({
      ok: false,
      code: 'unavailable',
      message: '本地认证服务尚未配置。',
    });
    await expect(signOutAuthSession({ fetchImpl: failedFetch })).resolves.toEqual({
      ok: false,
      code: 'server-error',
      message: '退出认证服务暂时不可用，请稍后重试。',
    });
    await expect(signOutAuthSession({ fetchImpl: unauthorizedMarkerFetch })).resolves.toEqual({
      ok: false,
      code: 'server-error',
      message: '退出认证服务暂时不可用，请稍后重试。',
    });
    expect(successFetch).toHaveBeenCalledWith(
      '/api/auth/sign-out',
      expect.objectContaining({ method: 'POST', credentials: 'same-origin', cache: 'no-store' }),
    );
  });
});
