import { randomBytes } from 'node:crypto';
import type { ModelConfig } from './model-config';
import { toSessionPublicModel } from './session-model-validation';

export const SESSION_MODEL_ID = 'session-model';
export const SESSION_MODEL_COOKIE = 'wf_session_model';
export const SESSION_MODEL_TTL_MS = 8 * 60 * 60 * 1000;

export type SessionModelConfig = {
  sessionId: string;
  label: string;
  baseUrl: string;
  model: string;
  apiKey: string | null;
  createdAt: number;
  expiresAt: number;
};

const registryKey = Symbol.for('wild-force.session-model-registry');
type RegistryState = Map<string, SessionModelConfig>;
const globalState = globalThis as typeof globalThis & { [registryKey]?: RegistryState };
const state: RegistryState = globalState[registryKey] ?? new Map();
globalState[registryKey] = state;

function createSessionId(): string {
  return randomBytes(16).toString('base64url');
}

export class SessionModelRegistry {
  get(sessionId: string | null | undefined, now = Date.now()): SessionModelConfig | null {
    if (!sessionId) return null;
    const value = state.get(sessionId);
    if (!value) return null;
    if (value.expiresAt <= now) {
      state.delete(sessionId);
      return null;
    }
    return { ...value };
  }

  put(input: Omit<SessionModelConfig, 'sessionId' | 'createdAt' | 'expiresAt'> & { sessionId?: string }, now = Date.now()): SessionModelConfig {
    const sessionId = input.sessionId ?? createSessionId();
    const value: SessionModelConfig = { sessionId, label: input.label, baseUrl: input.baseUrl, model: input.model, apiKey: input.apiKey, createdAt: now, expiresAt: now + SESSION_MODEL_TTL_MS };
    state.set(sessionId, value);
    return { ...value };
  }

  delete(sessionId: string | null | undefined): void {
    if (sessionId) state.delete(sessionId);
  }

  toModelConfig(value: SessionModelConfig): ModelConfig {
    return { id: SESSION_MODEL_ID, label: value.label, provider: 'custom', environment: 'development', baseUrl: value.baseUrl, model: value.model, apiKey: value.apiKey, available: true };
  }

  toPublic(value: SessionModelConfig) {
    return toSessionPublicModel(value);
  }
}

export const sessionModelRegistry = new SessionModelRegistry();
