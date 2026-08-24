import { describe, expect, it, vi } from 'vitest';
import {
  LocalChatPreflightError,
  runLocalChatPreflight,
  validateLocalChatPreflightEnv,
} from '../../scripts/chat-preflight-local-lib.mjs';

const secret = 'local-auth-secret-value';
const apiKey = 'local-bailian-key-value';
const password = 'local-database-password';

function validEnv(): Record<string, string> {
  return {
    APP_ENV: 'development',
    DATABASE_URL: `postgresql://wild_force:${password}@127.0.0.1:5432/wild_force_adapter_test`,
    DATABASE_SSL_MODE: 'disable',
    DATABASE_POOL_MAX: '2',
    AUTH_SECRET: secret,
    AUTH_BASE_URL: 'http://127.0.0.1:3000',
    CHAT_AUTH_QUOTA_ENABLED: 'true',
    BAILIAN_BASE_URL: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
    BAILIAN_MODEL: 'qwen3.7-plus',
    BAILIAN_API_KEY: apiKey,
  };
}

function ndjsonResponse(events: unknown[], status = 200): Response {
  return new Response(events.map((event) => JSON.stringify(event)).join('\n'), {
    status,
    headers: { 'content-type': 'application/x-ndjson; charset=utf-8' },
  });
}

describe('local chat preflight', () => {
  it('reports missing configuration by safe key names before loading runtime dependencies', () => {
    expect(() => validateLocalChatPreflightEnv({ APP_ENV: 'development' })).toThrowError(
      /DATABASE_URL.*AUTH_SECRET.*AUTH_BASE_URL.*CHAT_AUTH_QUOTA_ENABLED.*BAILIAN_API_KEY/,
    );
  });

  it('rejects remote databases and non-local auth base URLs before any request', async () => {
    const env = validEnv();
    env.DATABASE_URL = `postgresql://wild_force:${password}@db.example.com/wild_force_adapter_test`;
    env.AUTH_BASE_URL = 'https://auth.example.com';
    const post = vi.fn();
    await expect(runLocalChatPreflight({ env, post })).rejects.toMatchObject({
      name: 'LocalChatPreflightError',
      exitCode: 2,
      stage: 'configuration',
    });
    expect(post).not.toHaveBeenCalled();
  });

  it('rejects non-Bailian HTTPS hosts before exposing the configured API key', () => {
    const env = validEnv();
    env.BAILIAN_BASE_URL = 'https://model.example.com/chat/completions';
    expect(() => validateLocalChatPreflightEnv(env)).toThrowError('BAILIAN_HOST_NOT_ALLOWED');
  });

  it('accepts a strict successful stream and returns only a redacted summary', async () => {
    const post = vi.fn(async (request: Request) => {
      const body = await request.json() as { clientRequestId: string };
      return ndjsonResponse([
        { type: 'status', answerId: 'answer-preflight', clientRequestId: body.clientRequestId, kind: 'retrieving', message: '检索中' },
        { type: 'delta', answerId: 'answer-preflight', clientRequestId: body.clientRequestId, sequence: 0, text: '敏感回答正文', sourceKind: 'reviewed-knowledge' },
        { type: 'done', answerId: 'answer-preflight', clientRequestId: body.clientRequestId, outcome: 'answered', metadata: { modelVersion: 'qwen3.7-plus', knowledgeVersion: '2026-08-07.1' } },
      ]);
    });
    const summary = await runLocalChatPreflight({ env: validEnv(), post });
    expect(summary).toEqual({
      status: 'passed',
      mode: 'localhost-live-chat',
      eventCounts: { status: 1, delta: 1, citation: 0, referenceMedia: 0, done: 1 },
      knowledgeVersion: '2026-08-07.1',
      modelVersion: 'qwen3.7-plus',
      outcome: 'answered',
    });
    const serialized = JSON.stringify(summary);
    for (const forbidden of [secret, apiKey, password, '敏感回答正文', 'wf_guest_quota']) {
      expect(serialized).not.toContain(forbidden);
    }
  });

  it('fails closed on a validated model error without returning provider content', async () => {
    const post = vi.fn(async (request: Request) => {
      const body = await request.json() as { clientRequestId: string };
      return ndjsonResponse([
        { type: 'status', answerId: 'answer-preflight', clientRequestId: body.clientRequestId, kind: 'retrieving', message: '检索中' },
        { type: 'error', answerId: 'answer-preflight', clientRequestId: body.clientRequestId, code: 'MODEL_UNAVAILABLE', message: apiKey },
      ]);
    });
    await expect(runLocalChatPreflight({ env: validEnv(), post })).rejects.toEqual(
      new LocalChatPreflightError('chat-stream', 'MODEL_UNAVAILABLE', 1),
    );
  });
});
