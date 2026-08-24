import { describe, expect, it, vi } from 'vitest';
import { HistoryServiceError } from '@wild-force/history/service';
import {
  handleAccountHistoryAppendTurn,
  handleAccountHistoryAppendVersion,
  handleAccountHistoryCreate,
  handleAccountHistoryDelete,
  handleAccountHistoryList,
  handleAccountHistoryRename,
  handleAccountHistorySelectVersion,
} from './account-history-runtime';

const conversation = {
  conversationId: 'conversation-1',
  accountId: 'account-1',
  title: '训练频率',
  status: 'active' as const,
  createdAt: '2026-08-11T10:00:00.000Z',
  updatedAt: '2026-08-11T10:00:00.000Z',
  deletedAt: null,
  turns: [],
};

function request(cookie?: string): Request {
  return new Request('http://localhost:3000/api/history', {
    ...(cookie ? { headers: { cookie } } : {}),
  });
}

function mutationRequest(
  path: string,
  method: 'POST' | 'PATCH' | 'DELETE',
  body?: unknown,
  cookie = 'session=secret',
): Request {
  return new Request(`http://localhost:3000${path}?identity=other-account`, {
    method,
    headers: {
      cookie,
      'x-account-id': 'other-account',
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

function readyRuntime(historyService: NonNullable<Parameters<typeof handleAccountHistoryCreate>[1] extends infer Runtime
  ? Runtime extends { status: 'ready'; historyService: infer Service }
    ? Service
    : never
  : never>) {
  return {
    status: 'ready' as const,
    sessionReader: {
      api: {
        getSession: vi.fn(async () => ({
          session: { id: 'session-1', userId: 'account-1' },
          user: { id: 'account-1' },
        })),
      },
    },
    historyService,
  };
}

describe('account history runtime', () => {
  it('fails closed before reading a session when the runtime is disabled', async () => {
    const response = await handleAccountHistoryList(request('session=secret'), {
      status: 'disabled',
    });

    expect(response.status).toBe(503);
    expect(response.headers.get('cache-control')).toBe('no-store');
    await expect(response.json()).resolves.toEqual({
      error: 'HISTORY_UNAVAILABLE',
      message: '历史服务暂不可用。',
    });
  });

  it('rejects a missing account session without reading history', async () => {
    const getSession = vi.fn(async () => null);
    const list = vi.fn(async () => [conversation]);
    const response = await handleAccountHistoryList(request(), {
      status: 'ready',
      sessionReader: { api: { getSession } },
      historyService: { list },
    });

    expect(response.status).toBe(401);
    expect(getSession).not.toHaveBeenCalled();
    expect(list).not.toHaveBeenCalled();
    await expect(response.json()).resolves.toEqual({
      error: 'AUTH_REQUIRED',
      message: '请先登录后查看账号历史。',
    });
  });

  it('lists only the account resolved from the server Cookie Session', async () => {
    const getSession = vi.fn(async ({ headers }: { headers: Headers }) => {
      expect([...headers.keys()]).toEqual(['cookie']);
      expect(headers.get('cookie')).toBe('session=secret');
      return {
        session: { id: 'session-1', userId: 'account-1' },
        user: { id: 'account-1' },
      };
    });
    const list = vi.fn(async () => [conversation]);

    const response = await handleAccountHistoryList(
      new Request('http://localhost:3000/api/history?identity=other-account', {
        headers: { cookie: 'session=secret', 'x-account-id': 'other-account' },
      }),
      {
        status: 'ready',
        sessionReader: { api: { getSession } },
        historyService: { list },
      },
      { now: () => '2026-08-11T10:01:00.000Z' },
    );

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(list).toHaveBeenCalledWith({
      kind: 'account',
      accountId: 'account-1',
      sessionId: 'session-1',
    });
    await expect(response.json()).resolves.toEqual({ conversations: [conversation] });
  });

  it('normalizes session and history failures without leaking provider details', async () => {
    const brokenReaderResponse = await handleAccountHistoryList(request('session=secret'), {
      status: 'ready',
      sessionReader: {
        api: {
          getSession: async () => {
            throw new Error('cookie signature or database detail');
          },
        },
      },
      historyService: { list: vi.fn(async () => [conversation]) },
    });

    const brokenHistoryResponse = await handleAccountHistoryList(request('session=secret'), {
      status: 'ready',
      sessionReader: {
        api: {
          getSession: async () => ({
            session: { id: 'session-1', userId: 'account-1' },
            user: { id: 'account-1' },
          }),
        },
      },
      historyService: {
        list: async () => {
          throw new Error('select * from history_conversations');
        },
      },
    });

    for (const response of [brokenReaderResponse, brokenHistoryResponse]) {
      expect(response.status).toBe(503);
      expect(response.headers.get('cache-control')).toBe('no-store');
      await expect(response.json()).resolves.toEqual({
        error: 'HISTORY_UNAVAILABLE',
        message: '历史服务暂不可用。',
      });
    }
  });

  it('creates from the Cookie account with a server timestamp and stable replay status', async () => {
    const createIdempotent = vi
      .fn()
      .mockResolvedValueOnce({ created: true, record: conversation })
      .mockResolvedValueOnce({ created: false, record: conversation });
    const runtime = readyRuntime({ createIdempotent });
    const first = await handleAccountHistoryCreate(
      mutationRequest('/api/history', 'POST', {
        conversationId: 'conversation-1',
        title: ' 训练频率 ',
      }),
      runtime,
      { now: () => '2026-08-11T10:00:00.000Z' },
    );
    const replay = await handleAccountHistoryCreate(
      mutationRequest('/api/history', 'POST', {
        conversationId: 'conversation-1',
        title: '训练频率',
      }),
      runtime,
      { now: () => '2026-08-11T10:05:00.000Z' },
    );

    expect(first.status).toBe(201);
    expect(replay.status).toBe(200);
    expect(first.headers.get('cache-control')).toBe('no-store');
    expect(createIdempotent).toHaveBeenNthCalledWith(1, {
      actor: { kind: 'account', accountId: 'account-1', sessionId: 'session-1' },
      conversationId: 'conversation-1',
      title: '训练频率',
      createdAt: '2026-08-11T10:00:00.000Z',
    });
    await expect(first.json()).resolves.toEqual({ conversation });
  });

  it('rejects invalid write bodies before history mutation', async () => {
    const createIdempotent = vi.fn();
    const runtime = readyRuntime({ createIdempotent });
    const wrongContentType = await handleAccountHistoryCreate(
      new Request('http://localhost:3000/api/history', {
        method: 'POST',
        headers: { cookie: 'session=secret', 'content-type': 'text/plain' },
        body: '{}',
      }),
      runtime,
    );
    const forgedAccount = await handleAccountHistoryCreate(
      mutationRequest('/api/history', 'POST', {
        conversationId: 'conversation-1',
        title: '训练频率',
        accountId: 'other-account',
      }),
      runtime,
    );

    for (const response of [wrongContentType, forgedAccount]) {
      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toEqual({
        error: 'HISTORY_INVALID_REQUEST',
        message: '历史请求格式无效。',
      });
    }
    expect(createIdempotent).not.toHaveBeenCalled();
  });

  it('rejects a write without a Cookie Session before calling history', async () => {
    const createIdempotent = vi.fn();
    const response = await handleAccountHistoryCreate(
      mutationRequest(
        '/api/history',
        'POST',
        { conversationId: 'conversation-1', title: '训练频率' },
        '',
      ),
      {
        status: 'ready',
        sessionReader: { api: { getSession: vi.fn(async () => null) } },
        historyService: { createIdempotent },
      },
    );

    expect(response.status).toBe(401);
    expect(response.headers.get('cache-control')).toBe('no-store');
    await expect(response.json()).resolves.toEqual({
      error: 'AUTH_REQUIRED',
      message: '请先登录后管理账号历史。',
    });
    expect(createIdempotent).not.toHaveBeenCalled();
  });

  it('appends timestamp-free turn content using one server timestamp', async () => {
    const appendTurn = vi.fn(async () => ({
      ...conversation,
      updatedAt: '2026-08-11T10:02:00.000Z',
      turns: [{
        turnId: 'turn-1',
        question: '新手一周练几次？',
        answerVersions: [{ answerVersionId: 'answer-1', ordinal: 0, answer: '每周两到三次。', citations: [], outcome: 'answered' as const, createdAt: '2026-08-11T10:02:00.000Z' }],
        selectedAnswerVersionId: 'answer-1',
        createdAt: '2026-08-11T10:02:00.000Z',
      }],
    }));
    const response = await handleAccountHistoryAppendTurn(
      mutationRequest('/api/history/conversation-1/turns', 'POST', {
        turn: {
          turnId: 'turn-1',
          question: '新手一周练几次？',
          answerVersion: { answerVersionId: 'answer-1', answer: '每周两到三次。', citations: [], outcome: 'answered' },
        },
      }),
      'conversation-1',
      readyRuntime({ appendTurn }),
      { now: () => '2026-08-11T10:02:00.000Z' },
    );

    expect(response.status).toBe(200);
    expect(appendTurn).toHaveBeenCalledWith(
      { kind: 'account', accountId: 'account-1', sessionId: 'session-1' },
      'conversation-1',
      expect.objectContaining({
        turnId: 'turn-1',
        createdAt: '2026-08-11T10:02:00.000Z',
      }),
      '2026-08-11T10:02:00.000Z',
    );
  });

  it('appends and selects answer versions using the Cookie account', async () => {
    const appendVersion = vi.fn(async () => conversation);
    const selectVersion = vi.fn(async () => conversation);
    const runtime = readyRuntime({ appendVersion, selectVersion });
    const appended = await handleAccountHistoryAppendVersion(
      mutationRequest('/api/history/conversation-1/turns/turn-1/versions', 'POST', {
        answerVersion: { answerVersionId: 'answer-2', answer: '第二版回答。', citations: [], outcome: 'answered' },
      }),
      'conversation-1', 'turn-1', runtime, { now: () => '2026-08-11T10:05:00.000Z' },
    );
    const selected = await handleAccountHistorySelectVersion(
      mutationRequest('/api/history/conversation-1/turns/turn-1/selection', 'PATCH', { answerVersionId: 'answer-1' }),
      'conversation-1', 'turn-1', runtime, { now: () => '2026-08-11T10:06:00.000Z' },
    );
    expect(appended.status).toBe(200);
    expect(selected.status).toBe(200);
    expect(appendVersion).toHaveBeenCalledWith(
      { kind: 'account', accountId: 'account-1', sessionId: 'session-1' },
      'conversation-1', 'turn-1',
      { answerVersionId: 'answer-2', answer: '第二版回答。', citations: [], outcome: 'answered', createdAt: '2026-08-11T10:05:00.000Z' },
      '2026-08-11T10:05:00.000Z',
    );
    expect(selectVersion).toHaveBeenCalledWith(
      { kind: 'account', accountId: 'account-1', sessionId: 'session-1' },
      'conversation-1', 'turn-1', 'answer-1', '2026-08-11T10:06:00.000Z',
    );
  });

  it('maps version limit separately and rejects server-owned version fields', async () => {
    const appendVersion = vi.fn(async () => { throw new HistoryServiceError('version-limit', 'internal'); });
    const runtime = readyRuntime({ appendVersion });
    const invalid = await handleAccountHistoryAppendVersion(
      mutationRequest('/api/history/conversation-1/turns/turn-1/versions', 'POST', {
        answerVersion: { answerVersionId: 'answer-2', answer: '第二版回答。', citations: [], outcome: 'answered', ordinal: 1 },
      }), 'conversation-1', 'turn-1', runtime,
    );
    expect(invalid.status).toBe(400);
    expect(appendVersion).not.toHaveBeenCalled();
    const limited = await handleAccountHistoryAppendVersion(
      mutationRequest('/api/history/conversation-1/turns/turn-1/versions', 'POST', {
        answerVersion: { answerVersionId: 'answer-2', answer: '第二版回答。', citations: [], outcome: 'answered' },
      }), 'conversation-1', 'turn-1', runtime,
    );
    expect(limited.status).toBe(409);
    expect(limited.headers.get('cache-control')).toBe('no-store');
    await expect(limited.json()).resolves.toEqual({ error: 'HISTORY_VERSION_LIMIT', message: '该问题已保留 10 个回答版本。' });
  });

  it('maps typed write failures to non-leaking HTTP errors', async () => {
    const scenarios = [
      ['conversation-not-found', 404, 'HISTORY_NOT_FOUND'],
      ['idempotency-conflict', 409, 'HISTORY_CONFLICT'],
      ['transaction-failed', 503, 'HISTORY_UNAVAILABLE'],
    ] as const;

    for (const [code, status, publicError] of scenarios) {
      const response = await handleAccountHistoryRename(
        mutationRequest('/api/history/conversation-1', 'PATCH', { title: '新标题' }),
        'conversation-1',
        readyRuntime({
          rename: async () => {
            throw new HistoryServiceError(code, 'internal database or ownership detail');
          },
        }),
        { now: () => '2026-08-11T10:03:00.000Z' },
      );

      expect(response.status).toBe(status);
      expect((await response.json()).error).toBe(publicError);
    }
  });

  it('soft deletes idempotently and never returns history content', async () => {
    const remove = vi.fn(async () => undefined);
    const response = await handleAccountHistoryDelete(
      mutationRequest('/api/history/conversation-1', 'DELETE'),
      'conversation-1',
      readyRuntime({ remove }),
      { now: () => '2026-08-11T10:04:00.000Z' },
    );

    expect(response.status).toBe(204);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.text()).toBe('');
    expect(remove).toHaveBeenCalledWith(
      { kind: 'account', accountId: 'account-1', sessionId: 'session-1' },
      'conversation-1',
      '2026-08-11T10:04:00.000Z',
    );
  });

  it('rejects a delete request body before mutation', async () => {
    const remove = vi.fn();
    const response = await handleAccountHistoryDelete(
      mutationRequest(
        '/api/history/conversation-1',
        'DELETE',
        { unexpected: true },
      ),
      'conversation-1',
      readyRuntime({ remove }),
    );

    expect(response.status).toBe(400);
    expect(remove).not.toHaveBeenCalled();
  });
});
