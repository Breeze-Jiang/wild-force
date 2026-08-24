import { randomBytes } from 'node:crypto';
import type { ModelConfig } from './model-config';
import {
  SESSION_MODEL_COOKIE,
  SESSION_MODEL_ID,
  sessionModelRegistry,
} from './session-model-registry';
import {
  LOOPBACK_HOSTS,
  validateSessionModelInput,
  type SessionModelInput,
} from './session-model-validation';

export function readSessionModelId(request: Request): string | null {
  const cookieHeader = request.headers.get('cookie') ?? '';
  for (const part of cookieHeader.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === SESSION_MODEL_COOKIE) {
      try {
        return decodeURIComponent(rest.join('=')) || null;
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function sessionModelSettingsEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.APP_ENV !== 'production' && env.NODE_ENV !== 'production';
}

function normalizedHostname(hostname: string): string {
  const value = hostname.toLowerCase();
  return value.startsWith('[') && value.endsWith(']') ? value.slice(1, -1) : value;
}

export function isLoopbackSessionRequest(request: Request): boolean {
  try {
    return LOOPBACK_HOSTS.has(normalizedHostname(new URL(request.url).hostname));
  } catch {
    return false;
  }
}

export function isTrustedSessionModelMutation(request: Request): boolean {
  if (!isLoopbackSessionRequest(request)) return false;
  const fetchSite = request.headers.get('sec-fetch-site')?.toLowerCase();
  if (fetchSite === 'cross-site') return false;
  const origin = request.headers.get('origin');
  if (!origin) return true;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

export function createSessionModelId(): string {
  return randomBytes(16).toString('base64url');
}

function cookieSecurity(request: Request): string {
  const secure = new URL(request.url).protocol === 'https:' || process.env.NODE_ENV === 'production';
  return `HttpOnly; Path=/; SameSite=Strict${secure ? '; Secure' : ''}`;
}

export function setSessionModelCookie(request: Request, sessionId: string): string {
  return `${SESSION_MODEL_COOKIE}=${encodeURIComponent(sessionId)}; ${cookieSecurity(request)}; Max-Age=28800`;
}

export function clearSessionModelCookie(request: Request): string {
  return `${SESSION_MODEL_COOKIE}=; ${cookieSecurity(request)}; Max-Age=0`;
}

export function publicSessionModel(request: Request) {
  const sessionId = readSessionModelId(request);
  const value = sessionModelRegistry.get(sessionId);
  return value ? sessionModelRegistry.toPublic(value) : null;
}

export function publicSessionModelSettings(request: Request) {
  const sessionId = readSessionModelId(request);
  const value = sessionModelRegistry.get(sessionId);
  return value ? {
    ...sessionModelRegistry.toPublic(value),
    baseUrl: value.baseUrl,
    hasApiKey: Boolean(value.apiKey),
  } : null;
}

export function sessionModelConfig(request: Request): ModelConfig | null {
  const sessionId = readSessionModelId(request);
  const value = sessionModelRegistry.get(sessionId);
  return value ? sessionModelRegistry.toModelConfig(value) : null;
}

export function validateSessionInput(input: unknown) {
  return validateSessionModelInput(input);
}

export function saveSessionModel(request: Request, input: unknown) {
  const validated = validateSessionModelInput(input);
  if (!validated.ok) return validated;
  const rawApiKey = input && typeof input === 'object' && 'apiKey' in input
    ? (input as Pick<SessionModelInput, 'apiKey'>).apiKey
    : undefined;
  const existingId = readSessionModelId(request);
  const existing = sessionModelRegistry.get(existingId);
  const value = sessionModelRegistry.put({
    sessionId: existingId ?? createSessionModelId(),
    label: validated.value.label,
    baseUrl: validated.value.baseUrl,
    model: validated.value.model,
    apiKey: rawApiKey === undefined || rawApiKey.trim() === ''
      ? existing?.apiKey ?? null
      : validated.value.apiKey,
  });
  return { ok: true as const, value, cookie: setSessionModelCookie(request, value.sessionId) };
}

export { SESSION_MODEL_ID };
