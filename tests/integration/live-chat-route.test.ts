import { describe, expect, it } from 'vitest';
import type { KnowledgeContextProvider, ModelClient, ModelInput } from '@wild-force/answer/types';
import { FakeModelClient } from '../../apps/web/src/lib/adapters/fake-model-client';
import {
  POST,
  createLiveChatPostHandler,
  createLiveChatResponse,
} from '../../apps/web/src/app/api/chat/route';
import { createChatAuthQuotaGate } from '@wild-force/auth/chat-auth-quota';
import { createConfiguredLiveChatPostHandler } from '../../apps/web/src/app/api/chat/route';
import { liveChatRequestSchema } from '@wild-force/contracts/live-chat';

async function collectNdjson(response: Response) {
  return (await response.text()).trim().split('\n').filter(Boolean).map((line) => JSON.parse(line) as unknown);
}

const knowledge: KnowledgeContextProvider = {
  async search() {
    return {
      outcome: 'matched',
      snapshotVersion: '2026-08-07.1',
      contexts: [{
        sourceId: 'source-acsm', institution: 'ACSM', title: 'Progression models',
        url: 'https://example.com/acsm', supportedClaim: '健康成年新手可从每周 2–3 次开始。',
        excerpt: '规律、渐进地训练。',
      }],
      media: [{
        mediaId: 'demo-squat-001',
        creatorName: '示例教练',
        title: '深蹲动作学习示例',
        summaryZh: '演示动作要点。',
        purpose: '动作学习',
        originalUrl: 'https://www.douyin.com/video/123',
        playbackMode: 'external-original' as const,
        conflictState: 'aligned' as const,
      }],
    };
  },
};

describe('live chat route', () => {
  it('reserves an account regeneration slot before quota and dependencies', async () => {
    const calls: string[] = [];
    const reservation = {
      actor: { kind: 'account' as const, accountId: 'account-1', sessionId: 'session-1' },
      conversationId: 'conversation-100', turnId: 'turn-1', clientRequestId: 'regenerate-order-1',
    };
    const handler = createLiveChatPostHandler({
      reservationGate: {
        async reserve() { calls.push('reserve'); return reservation; },
        async release() { calls.push('release'); },
        async finalize() { calls.push('finalize'); },
      },
      authQuotaGate: {
        async authorize() {
          calls.push('quota');
          return {
            context: { kind: 'account' as const, accountId: 'account-1', sessionId: 'session-1' },
            quota: {
              decision: { status: 'blocked' as const, counted: false as const, remaining: 0, resetAt: '2099-01-01T00:00:00.000Z' },
              status: { identity: 'account' as const, limit: 50, used: 50, remaining: 0, resetAt: '2099-01-01T00:00:00.000Z' },
            },
          };
        },
      },
      loadDependencies: async () => { calls.push('dependencies'); return { knowledge, model: new FakeModelClient() }; },
    });
    const response = await handler(new Request('http://localhost/api/chat', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        question: '新手一周练几次？', conversationId: 'conversation-100', clientRequestId: 'regenerate-order-1',
        regeneration: { conversationId: 'conversation-100', turnId: 'turn-1' },
      }),
    }));
    expect(response.status).toBe(429);
    expect(calls).toEqual(['reserve', 'quota', 'release']);
  });

  it('short-circuits a version limit before quota and model dependencies', async () => {
    const calls: string[] = [];
    const handler = createLiveChatPostHandler({
      reservationGate: {
        async reserve() {
          calls.push('reserve');
          const error = new Error('limit') as Error & { code: string };
          error.code = 'version-limit';
          throw error;
        },
        async release() { calls.push('release'); },
        async finalize() { calls.push('finalize'); },
      },
      authQuotaGate: { async authorize() { calls.push('quota'); throw new Error('must not run'); } },
      loadDependencies: async () => { calls.push('dependencies'); throw new Error('must not run'); },
    });
    const response = await handler(new Request('http://localhost/api/chat', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        question: '新手一周练几次？', conversationId: 'conversation-100', clientRequestId: 'regenerate-limit-1',
        regeneration: { conversationId: 'conversation-100', turnId: 'turn-1' },
      }),
    }));
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: 'HISTORY_VERSION_LIMIT', message: '该问题已保留 10 个回答版本。' });
    expect(calls).toEqual(['reserve']);
  });

  it('finalizes a complete regenerated answer with its stable answer id', async () => {
    const finalized: unknown[] = [];
    const reservation = {
      actor: { kind: 'account' as const, accountId: 'account-1', sessionId: 'session-1' },
      conversationId: 'conversation-100', turnId: 'turn-1', clientRequestId: 'regenerate-finalize-1',
    };
    const response = createLiveChatResponse(
      {
        question: '新手一周练几次？', conversationId: 'conversation-100', clientRequestId: 'regenerate-finalize-1',
        regeneration: { conversationId: 'conversation-100', turnId: 'turn-1' },
      },
      new AbortController().signal,
      { knowledge, model: new FakeModelClient() },
      {
        reservation,
        completedAt: () => '2026-08-12T12:00:00.000Z',
        gate: {
          async reserve() { return reservation; },
          async release() {},
          async finalize(_reservation, version) { finalized.push(version); },
        },
      },
    );
    const events = await collectNdjson(response);
    const done = events.find((event) => (event as { type?: string }).type === 'done') as { answerId: string };
    expect(finalized).toEqual([expect.objectContaining({
      answerVersionId: done.answerId,
      outcome: 'answered',
      metadata: { modelVersion: 'fake-model-1', knowledgeVersion: '2026-08-07.1' },
      createdAt: '2026-08-12T12:00:00.000Z',
    })]);
  });

  it('releases a regenerated answer reservation when the stream ends without done', async () => {
    const calls: string[] = [];
    const reservation = {
      actor: { kind: 'account' as const, accountId: 'account-1', sessionId: 'session-1' },
      conversationId: 'conversation-100', turnId: 'turn-1', clientRequestId: 'regenerate-incomplete-1',
    };
    const model: ModelClient = {
      modelVersion: 'test-model-1',
      async *stream() {
        yield { type: 'error' as const, code: 'MODEL_UNAVAILABLE' as const, message: 'temporarily unavailable' };
      },
    };
    const response = createLiveChatResponse(
      {
        question: '新手一周练几次？', conversationId: 'conversation-100', clientRequestId: 'regenerate-incomplete-1',
        regeneration: { conversationId: 'conversation-100', turnId: 'turn-1' },
      },
      new AbortController().signal,
      { knowledge, model },
      {
        reservation,
        completedAt: () => '2026-08-12T12:00:00.000Z',
        gate: {
          async reserve() { return reservation; },
          async release() { calls.push('release'); },
          async finalize() { calls.push('finalize'); },
        },
      },
    );

    const events = await collectNdjson(response);
    expect(events).toEqual(expect.arrayContaining([expect.objectContaining({ type: 'error' })]));
    expect(calls).toEqual(['release']);
  });

  it('accepts strict regeneration intent only for the same conversation', () => {
    expect(liveChatRequestSchema.parse({
      question: '请重新回答。',
      conversationId: 'conversation-100',
      clientRequestId: 'regenerate-1',
      regeneration: { conversationId: 'conversation-100', turnId: 'turn-1' },
    })).toEqual({
      question: '请重新回答。',
      conversationId: 'conversation-100',
      clientRequestId: 'regenerate-1',
      regeneration: { conversationId: 'conversation-100', turnId: 'turn-1' },
    });
    expect(() => liveChatRequestSchema.parse({
      question: '请重新回答。',
      clientRequestId: 'regenerate-2',
      regeneration: { conversationId: 'conversation-100', turnId: 'turn-1' },
    })).toThrow();
    expect(() => liveChatRequestSchema.parse({
      question: '请重新回答。',
      conversationId: 'conversation-100',
      clientRequestId: 'regenerate-3',
      regeneration: { conversationId: 'conversation-200', turnId: 'turn-1' },
    })).toThrow();
    expect(() => liveChatRequestSchema.parse({
      question: '请重新回答。',
      conversationId: 'conversation-100',
      clientRequestId: 'regenerate-4',
      regeneration: { conversationId: 'conversation-100', turnId: 'turn-1', accountId: 'forged' },
    })).toThrow();
  });

  it('streams an arbitrary fitness question with evidence metadata', async () => {
    const response = createLiveChatResponse(
      { question: '力量训练后一定要喝蛋白粉吗？', clientRequestId: 'req-100' },
      new AbortController().signal,
      { knowledge, model: new FakeModelClient() },
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const events = await collectNdjson(response);
    expect(events).toContainEqual(expect.objectContaining({ type: 'citation' }));
    expect(events).toContainEqual(expect.objectContaining({ type: 'reference-media', media: expect.objectContaining({ mediaId: 'demo-squat-001' }) }));
    expect(events).toContainEqual(expect.objectContaining({
      type: 'done',
      outcome: 'answered',
      metadata: { modelVersion: 'fake-model-1', knowledgeVersion: '2026-08-07.1' },
    }));
  });

  it('forwards bounded history to retrieval and the model adapter', async () => {
    let retrievalQuery = '';
    let modelHistory: ModelInput['history'] = [];
    const model: ModelClient = {
      async *stream(input: ModelInput) {
        modelHistory = input.history;
        yield { type: 'text' as const, text: '继续回答。' };
      },
    };
    const response = createLiveChatResponse(
      {
        question: '那每次做几组？',
        conversationId: 'conversation-100',
        clientRequestId: 'req-101',
        history: [{ question: '新手一周练几次？', answer: '可以从每周 2–3 次开始。' }],
      },
      new AbortController().signal,
      {
        knowledge: {
          async search(query) {
            retrievalQuery = query;
            return knowledge.search(query, new AbortController().signal);
          },
        },
        model,
      },
    );
    const events = await collectNdjson(response);
    expect(retrievalQuery).toContain('新手一周练几次？');
    expect(retrievalQuery).toContain('那每次做几组？');
    expect(modelHistory).toEqual([{ question: '新手一周练几次？', answer: '可以从每周 2–3 次开始。' }]);
    expect(events).toContainEqual(expect.objectContaining({ type: 'done', outcome: 'answered' }));
  });

  it('rejects malformed public requests without internal details', async () => {
    const response = await POST(new Request('http://localhost/api/chat', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ question: '', clientRequestId: 'bad id' }),
    }));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'INVALID_REQUEST', message: '请求格式无效。' });
  });

  it('blocks quota before loading knowledge or model dependencies', async () => {
    let dependenciesLoaded = false;
    const handler = createLiveChatPostHandler({
      authQuotaGate: {
        async authorize() {
          return {
            context: { kind: 'guest' as const, bucketId: 'guest:test' },
            quota: {
              decision: {
                status: 'blocked' as const,
                counted: false as const,
                remaining: 0 as const,
                resetAt: '2099-01-01T00:00:00.000Z',
              },
              status: {
                identity: 'guest' as const,
                limit: 10,
                used: 10,
                remaining: 0,
                resetAt: '2099-01-01T00:00:00.000Z',
              },
            },
          };
        },
      },
      loadDependencies: async () => {
        dependenciesLoaded = true;
        throw new Error('should not load dependencies');
      },
    });
    const response = await handler(new Request('http://localhost/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ question: '还能继续练吗？', clientRequestId: 'quota-blocked-1' }),
    }));
    expect(response.status).toBe(429);
    expect(response.headers.get('retry-after')).toBeTruthy();
    expect(await response.json()).toEqual({
      error: 'QUOTA_EXCEEDED',
      message: '当前配额已用尽，请稍后重试。',
    });
    expect(dependenciesLoaded).toBe(false);
  });

  it('fails closed when the server auth gate cannot resolve a session', async () => {
    let dependenciesLoaded = false;
    const handler = createLiveChatPostHandler({
      authQuotaGate: {
        async authorize() {
          throw new Error('session store unavailable');
        },
      },
      loadDependencies: async () => {
        dependenciesLoaded = true;
        return { knowledge, model: new FakeModelClient() };
      },
    });
    const response = await handler(new Request('http://localhost/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ question: '还能继续练吗？', clientRequestId: 'auth-failed-1' }),
    }));
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: 'AUTH_UNAVAILABLE',
      message: '认证服务暂时不可用，请稍后重试。',
    });
    expect(dependenciesLoaded).toBe(false);
  });

  it('classifies quota-store failures as unavailable before loading answer dependencies', async () => {
    let dependenciesLoaded = false;
    const handler = createLiveChatPostHandler({
      authQuotaGate: createChatAuthQuotaGate({
        sessionReader: {
          api: {
            async getSession() {
              return null;
            },
          },
        },
        quotaService: {
          async consume() {
            throw new Error('quota store unavailable');
          },
          async getStatus() {
            throw new Error('quota store unavailable');
          },
        },
        guestBucketId: () => 'guest:test-device',
        now: () => '2026-08-11T00:00:00.000Z',
      }),
      loadDependencies: async () => {
        dependenciesLoaded = true;
        return { knowledge, model: new FakeModelClient() };
      },
    });
    const response = await handler(new Request('http://localhost/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ question: '今天还能训练吗？', clientRequestId: 'quota-failed-1' }),
    }));
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: 'AUTH_UNAVAILABLE',
      message: '认证服务暂时不可用，请稍后重试。',
    });
    expect(dependenciesLoaded).toBe(false);
  });

  it.each(['test', 'demo'] as const)('keeps the explicit no-gate seam in APP_ENV=%s', async (environment) => {
    const handler = createConfiguredLiveChatPostHandler({
      env: { APP_ENV: environment },
      loadDependencies: async () => ({ knowledge, model: new FakeModelClient() }),
    });
    const response = await handler(new Request('http://localhost/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ question: '新手怎么开始训练？', clientRequestId: 'test-seam-1' }),
    }));
    expect(response.status).toBe(200);
    expect(response.headers.get('set-cookie')).toBeNull();
  });

  it('fails closed when the persistent gate flag or auth configuration is incomplete', async () => {
    for (const env of [
      { APP_ENV: 'development' },
      { APP_ENV: 'development', CHAT_AUTH_QUOTA_ENABLED: 'true' },
    ]) {
      let dependenciesLoaded = false;
      const handler = createConfiguredLiveChatPostHandler({
        env,
        loadDependencies: async () => {
          dependenciesLoaded = true;
          return { knowledge, model: new FakeModelClient() };
        },
      });
      const response = await handler(new Request('http://localhost/api/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ question: '新手怎么开始训练？', clientRequestId: 'config-closed-1' }),
      }));
      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({
        error: 'AUTH_UNAVAILABLE',
        message: '认证服务暂时不可用，请稍后重试。',
      });
      expect(dependenciesLoaded).toBe(false);
    }
  });

  it('allows the explicit local live-model seam only from loopback development requests', async () => {
    let dependenciesLoaded = false;
    const handler = createConfiguredLiveChatPostHandler({
      env: { APP_ENV: 'development', LOCAL_LIVE_MODEL_ENABLED: 'true' },
      loadDependencies: async () => {
        dependenciesLoaded = true;
        return { knowledge, model: new FakeModelClient() };
      },
    });
    const localResponse = await handler(new Request('http://127.0.0.1/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ question: '新手怎么开始训练？', clientRequestId: 'local-live-1' }),
    }));
    expect(localResponse.status).toBe(200);
    expect(dependenciesLoaded).toBe(true);

    const remoteHandler = createConfiguredLiveChatPostHandler({
      env: { APP_ENV: 'development', LOCAL_LIVE_MODEL_ENABLED: 'true' },
      loadDependencies: async () => ({ knowledge, model: new FakeModelClient() }),
    });
    const remoteResponse = await remoteHandler(new Request('https://wild-force.example/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ question: '新手怎么开始训练？', clientRequestId: 'local-live-2' }),
    }));
    expect(remoteResponse.status).toBe(503);
    expect(await remoteResponse.json()).toEqual({
      error: 'AUTH_UNAVAILABLE',
      message: '认证服务暂时不可用，请稍后重试。',
    });
  });

  it('uses a signed guest cookie and preserves it on a blocked response', async () => {
    let observedBucket = '';
    const handler = createConfiguredLiveChatPostHandler({
      env: {
        APP_ENV: 'development',
        CHAT_AUTH_QUOTA_ENABLED: 'true',
        DATABASE_URL: 'postgresql://user:password@localhost:5432/wild_force_auth',
        DATABASE_SSL_MODE: 'disable',
        DATABASE_POOL_MAX: '2',
        AUTH_SECRET: 'a-local-secret-that-is-long-enough',
        AUTH_BASE_URL: 'http://localhost:3000',
      },
      runtimeProvider: () => ({
        status: 'ready',
        sessionReader: { api: { async getSession() { return null; } } },
        quotaService: {
          async consume(input) {
            observedBucket = input.bucketId;
            return {
              decision: { status: 'blocked' as const, counted: false as const, remaining: 0, resetAt: '2099-01-01T00:00:00.000Z' },
              status: { identity: 'guest' as const, limit: 10, used: 10, remaining: 0, resetAt: '2099-01-01T00:00:00.000Z' },
            };
          },
          async getStatus() { throw new Error('not used'); },
        },
      }),
      cookieOptions: {
        now: () => new Date('2026-08-12T12:00:00.000Z'),
        randomBytes: () => new Uint8Array(16).fill(5),
      },
      loadDependencies: async () => { throw new Error('must not load'); },
    });
    const response = await handler(new Request('http://localhost/api/chat?identity=account', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-account-id': 'forged-account',
      },
      body: JSON.stringify({ question: '新手怎么开始训练？', clientRequestId: 'guest-cookie-1' }),
    }));
    expect(response.status).toBe(429);
    expect(observedBucket).toMatch(/^guest:/);
    expect(response.headers.get('set-cookie')).toContain('wf_guest_quota=');
  });

  it('reuses a valid guest cookie and preserves a newly issued cookie on downstream failure', async () => {
    const env = {
      APP_ENV: 'development',
      CHAT_AUTH_QUOTA_ENABLED: 'true',
      DATABASE_URL: 'postgresql://user:password@localhost:5432/wild_force_auth',
      DATABASE_SSL_MODE: 'disable',
      DATABASE_POOL_MAX: '2',
      AUTH_SECRET: 'a-local-secret-that-is-long-enough',
      AUTH_BASE_URL: 'http://localhost:3000',
    };
    const buckets: string[] = [];
    const handler = createConfiguredLiveChatPostHandler({
      env,
      runtimeProvider: () => ({
        status: 'ready',
        sessionReader: { api: { async getSession() { return null; } } },
        quotaService: {
          async consume(input) {
            buckets.push(input.bucketId);
            return {
              decision: { status: 'allowed' as const, counted: true as const, remaining: 9, resetAt: '2099-01-01T00:00:00.000Z' },
              status: { identity: 'guest' as const, limit: 10, used: 1, remaining: 9, resetAt: '2099-01-01T00:00:00.000Z' },
            };
          },
          async getStatus() { throw new Error('not used'); },
        },
      }),
      cookieOptions: {
        now: () => new Date('2026-08-12T12:00:00.000Z'),
        randomBytes: () => new Uint8Array(16).fill(6),
      },
      loadDependencies: async () => { throw new Error('knowledge unavailable'); },
    });
    const requestBody = JSON.stringify({ question: '新手怎么开始训练？', clientRequestId: 'cookie-reuse-1' });
    const first = await handler(new Request('http://localhost/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: requestBody,
    }));
    expect(first.status).toBe(503);
    const cookie = first.headers.get('set-cookie');
    expect(cookie).toContain('wf_guest_quota=');
    const cookiePair = cookie?.split(';', 1)[0];

    const second = await handler(new Request('http://localhost/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: cookiePair ?? '' },
      body: requestBody,
    }));
    expect(second.status).toBe(503);
    expect(second.headers.get('set-cookie')).toBeNull();
    expect(buckets).toHaveLength(2);
    expect(buckets[1]).toBe(buckets[0]);
  });
});
