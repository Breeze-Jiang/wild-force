export type SessionModelPublic = {
  id: string;
  label: string;
  provider: string;
  model: string;
  baseUrl: string;
  hasApiKey: boolean;
};

export type SessionModelInput = {
  label: string;
  baseUrl: string;
  model: string;
  apiKey?: string;
};

type ClientResult<T> =
  | { ok: true; value: T }
  | { ok: false; message: string; field?: string };

async function parseError(response: Response): Promise<{ message: string; field?: string }> {
  try {
    const payload = await response.json() as { message?: unknown; field?: unknown };
    return {
      message: typeof payload.message === 'string' ? payload.message : '请求失败，请稍后重试。',
      ...(typeof payload.field === 'string' ? { field: payload.field } : {}),
    };
  } catch {
    return { message: '请求失败，请稍后重试。' };
  }
}

export async function readSessionModel(signal?: AbortSignal): Promise<ClientResult<SessionModelPublic | null>> {
  try {
    const response = await fetch('/api/models/session', { cache: 'no-store', ...(signal ? { signal } : {}) });
    if (!response.ok) return { ok: false, ...(await parseError(response)) };
    const payload = await response.json() as { model?: SessionModelPublic | null };
    return { ok: true, value: payload.model ?? null };
  } catch {
    return { ok: false, message: '配置服务暂时不可用。' };
  }
}

export async function saveSessionModel(input: SessionModelInput, signal?: AbortSignal): Promise<ClientResult<SessionModelPublic>> {
  try {
    const response = await fetch('/api/models/session', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(input),
      ...(signal ? { signal } : {}),
    });
    if (!response.ok) return { ok: false, ...(await parseError(response)) };
    const payload = await response.json() as { model?: SessionModelPublic };
    if (!payload.model) return { ok: false, message: '配置保存失败。' };
    return { ok: true, value: payload.model };
  } catch {
    return { ok: false, message: '配置服务暂时不可用。' };
  }
}

export async function testSessionModel(input: SessionModelInput, signal?: AbortSignal): Promise<ClientResult<true>> {
  try {
    const response = await fetch('/api/models/session/test', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(input),
      ...(signal ? { signal } : {}),
    });
    if (!response.ok) return { ok: false, ...(await parseError(response)) };
    return { ok: true, value: true };
  } catch {
    return { ok: false, message: '配置服务暂时不可用。' };
  }
}

export async function deleteSessionModel(signal?: AbortSignal): Promise<ClientResult<true>> {
  try {
    const response = await fetch('/api/models/session', { method: 'DELETE', ...(signal ? { signal } : {}) });
    if (!response.ok) return { ok: false, ...(await parseError(response)) };
    return { ok: true, value: true };
  } catch {
    return { ok: false, message: '配置服务暂时不可用。' };
  }
}
