export type AuthClientErrorCode =
  | 'unavailable'
  | 'invalid-credentials'
  | 'not-allowlisted'
  | 'server-error';

export type AuthClientResult =
  | { ok: true }
  | { ok: false; code: AuthClientErrorCode; message: string };

export type AuthRuntimeAvailability =
  | { available: true }
  | { available: false; code: 'unavailable' | 'server-error' };

export type EmailPasswordAuthInput = {
  intent: 'login' | 'register';
  email: string;
  password: string;
  fetchImpl?: typeof fetch;
};

export type AuthSignOutInput = {
  fetchImpl?: typeof fetch;
};

type AuthErrorBody = {
  error?: unknown;
  message?: unknown;
};

export function getAuthEndpoint(
  intent: EmailPasswordAuthInput['intent'],
): '/api/auth/sign-in/email' | '/api/auth/sign-up/email' {
  return intent === 'register'
    ? '/api/auth/sign-up/email'
    : '/api/auth/sign-in/email';
}

async function readErrorBody(response: Response): Promise<AuthErrorBody> {
  try {
    const body: unknown = await response.json();
    if (!body || typeof body !== 'object') return {};
    const record = body as Record<string, unknown>;
    return {
      error: record.error,
      message: record.message,
    };
  } catch {
    return {};
  }
}

export async function probeAuthRuntime(
  fetchImpl: typeof fetch = fetch,
): Promise<AuthRuntimeAvailability> {
  try {
    const response = await fetchImpl('/api/auth/get-session', {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { accept: 'application/json' },
    });
    if (response.ok) return { available: true };
    const body = await readErrorBody(response);
    if (response.status === 503 && body.error === 'AUTH_UNAVAILABLE') {
      return { available: false, code: 'unavailable' };
    }
    return { available: false, code: 'server-error' };
  } catch {
    return { available: false, code: 'server-error' };
  }
}

function unavailableResult(): AuthClientResult {
  return {
    ok: false,
    code: 'unavailable',
    message: '本地认证服务尚未配置。',
  };
}

function failureResult(
  input: EmailPasswordAuthInput,
  response: Response,
  body: AuthErrorBody,
): AuthClientResult {
  if (response.status === 503 && body.error === 'AUTH_UNAVAILABLE') {
    return unavailableResult();
  }

  if (response.status >= 400 && response.status < 500) {
    if (input.intent === 'register') {
      return {
        ok: false,
        code: 'not-allowlisted',
        message: '该账号尚未获得内测资格，请联系管理员。',
      };
    }
    return {
      ok: false,
      code: 'invalid-credentials',
      message: '账号或密码不正确。',
    };
  }

  return {
    ok: false,
    code: 'server-error',
    message: '认证服务暂时不可用，请稍后重试。',
  };
}

export async function submitEmailPasswordAuth(
  input: EmailPasswordAuthInput,
): Promise<AuthClientResult> {
  const fetchImpl = input.fetchImpl ?? fetch;
  try {
    const response = await fetchImpl(getAuthEndpoint(input.intent), {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(
        input.intent === 'register'
          ? {
              email: input.email.trim(),
              password: input.password,
              name: '野性力量用户',
            }
          : {
              email: input.email.trim(),
              password: input.password,
            },
      ),
    });

    if (response.ok) return { ok: true };
    return failureResult(input, response, await readErrorBody(response));
  } catch {
    return {
      ok: false,
      code: 'server-error',
      message: '认证服务连接失败，请稍后重试。',
    };
  }
}

export async function signOutAuthSession(
  input: AuthSignOutInput = {},
): Promise<AuthClientResult> {
  const fetchImpl = input.fetchImpl ?? fetch;
  try {
    const response = await fetchImpl('/api/auth/sign-out', {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { accept: 'application/json' },
    });

    if (response.ok) return { ok: true };
    const body = await readErrorBody(response);
    if (response.status === 503 && body.error === 'AUTH_UNAVAILABLE') {
      return unavailableResult();
    }
    return {
      ok: false,
      code: 'server-error',
      message: '退出认证服务暂时不可用，请稍后重试。',
    };
  } catch {
    return {
      ok: false,
      code: 'server-error',
      message: '退出认证服务连接失败，请稍后重试。',
    };
  }
}
