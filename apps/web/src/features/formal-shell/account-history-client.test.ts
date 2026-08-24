import { describe, expect, it, vi } from 'vitest';
import {
  appendAccountHistoryAnswerVersion,
  appendAccountHistoryTurn,
  createAccountHistoryConversation,
  deleteAccountHistoryConversation,
  readAccountHistory,
  renameAccountHistoryConversation,
  selectAccountHistoryAnswerVersion,
} from './account-history-client';

const conversation = {
  conversationId: 'conversation-cloud-1',
  accountId: 'account-cloud-1',
  title: '云端训练记录',
  status: 'active' as const,
  createdAt: '2026-08-11T10:00:00.000Z',
  updatedAt: '2026-08-11T10:00:00.000Z',
  deletedAt: null,
  turns: [],
};

function jsonResponse(status: number, body: unknown): Response {
  return Response.json(body, { status });
}

describe('account history client', () => {
  it('reads strict account history with same-origin Cookie semantics', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(200, { conversations: [conversation] }),
    );

    await expect(
      readAccountHistory({ fetchImpl: fetchImpl as typeof fetch }),
    ).resolves.toEqual({
      status: 'remote-writable',
      conversations: [conversation],
    });
    expect(fetchImpl).toHaveBeenCalledWith('/api/history', {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { accept: 'application/json' },
    });
  });

  it('allows demo fallback only for the exact unavailable response', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(503, {
        error: 'HISTORY_UNAVAILABLE',
        message: '历史服务暂不可用。',
      }),
    );

    await expect(
      readAccountHistory({ fetchImpl: fetchImpl as typeof fetch }),
    ).resolves.toEqual({ status: 'demo-fallback' });
  });

  it('maps the exact missing-session response to auth-required', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(401, {
        error: 'AUTH_REQUIRED',
        message: '请先登录后查看账号历史。',
      }),
    );

    await expect(
      readAccountHistory({ fetchImpl: fetchImpl as typeof fetch }),
    ).resolves.toEqual({ status: 'auth-required' });
  });

  it.each([
    [503, { error: 'AUTH_REQUIRED', message: 'wrong status' }],
    [401, { error: 'HISTORY_UNAVAILABLE', message: 'wrong status' }],
    [500, { error: 'HISTORY_UNAVAILABLE', message: 'provider failed' }],
    [200, { conversations: [conversation], accountId: 'forged-account' }],
    [200, { conversations: [{ ...conversation, title: '' }] }],
  ])('fails closed for status/body mismatch %#', async (status, body) => {
    const fetchImpl = vi.fn(async () => jsonResponse(status, body));

    await expect(
      readAccountHistory({ fetchImpl: fetchImpl as typeof fetch }),
    ).resolves.toEqual({
      status: 'error',
      message: '账号历史暂时无法读取，请稍后重试。',
    });
  });

  it('normalizes malformed JSON and network failures', async () => {
    const malformed = vi.fn(async () =>
      new Response('{broken', {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
    await expect(
      readAccountHistory({ fetchImpl: malformed as typeof fetch }),
    ).resolves.toEqual({
      status: 'error',
      message: '账号历史暂时无法读取，请稍后重试。',
    });

    const failed = vi.fn(async () => {
      throw new Error('connection refused with provider details');
    });
    await expect(
      readAccountHistory({ fetchImpl: failed as typeof fetch }),
    ).resolves.toEqual({
      status: 'error',
      message: '账号历史暂时无法读取，请稍后重试。',
    });
  });

  it('returns an ignorable result for an aborted request', async () => {
    const controller = new AbortController();
    controller.abort();
    const fetchImpl = vi.fn(async () => {
      throw new DOMException('aborted', 'AbortError');
    });

    await expect(
      readAccountHistory({
        fetchImpl: fetchImpl as typeof fetch,
        signal: controller.signal,
      }),
    ).resolves.toEqual({ status: 'aborted' });
  });

  it('creates and appends with strict same-origin timestamp-free requests', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(200, { conversation }),
    );
    const turn = {
      turnId: 'turn-1',
      question: '新手一周练几次？',
      answerVersion: {
        answerVersionId: 'answer-1', answer: '每周两到三次。', citations: [], outcome: 'answered' as const,
      },
    };

    await expect(
      createAccountHistoryConversation({
        conversationId: conversation.conversationId,
        title: conversation.title,
        fetchImpl: fetchImpl as typeof fetch,
      }),
    ).resolves.toEqual({ status: 'success', conversation });
    await expect(
      appendAccountHistoryTurn({
        conversationId: conversation.conversationId,
        turn,
        fetchImpl: fetchImpl as typeof fetch,
      }),
    ).resolves.toEqual({ status: 'success', conversation });

    expect(fetchImpl).toHaveBeenNthCalledWith(1, '/api/history', {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { accept: 'application/json', 'content-type': 'application/json' },
      body: JSON.stringify({
        conversationId: conversation.conversationId,
        title: conversation.title,
      }),
    });
    expect(fetchImpl).toHaveBeenNthCalledWith(
      2,
      `/api/history/${conversation.conversationId}/turns`,
      expect.objectContaining({ body: JSON.stringify({ turn }) }),
    );
  });

  it('renames and deletes cloud conversations without client identity fields', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(200, { conversation }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    await expect(
      renameAccountHistoryConversation({
        conversationId: conversation.conversationId,
        title: '新标题',
        fetchImpl: fetchImpl as typeof fetch,
      }),
    ).resolves.toEqual({ status: 'success', conversation });
    await expect(
      deleteAccountHistoryConversation({
        conversationId: conversation.conversationId,
        fetchImpl: fetchImpl as typeof fetch,
      }),
    ).resolves.toEqual({ status: 'success' });

    expect(fetchImpl).toHaveBeenNthCalledWith(
      1,
      `/api/history/${conversation.conversationId}`,
      expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ title: '新标题' }) }),
    );
    expect(fetchImpl).toHaveBeenNthCalledWith(
      2,
      `/api/history/${conversation.conversationId}`,
      expect.objectContaining({ method: 'DELETE' }),
    );
  });

  it('appends and selects answer versions through strict resource paths', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(200, { conversation }));
    const answerVersion = {
      answerVersionId: 'answer-2', answer: '第二版回答。', citations: [], outcome: 'answered' as const,
    };
    await appendAccountHistoryAnswerVersion({
      conversationId: 'conversation-1', turnId: 'turn-1', answerVersion,
      fetchImpl: fetchImpl as typeof fetch,
    });
    await selectAccountHistoryAnswerVersion({
      conversationId: 'conversation-1', turnId: 'turn-1', answerVersionId: 'answer-1',
      fetchImpl: fetchImpl as typeof fetch,
    });
    expect(fetchImpl).toHaveBeenNthCalledWith(
      1, '/api/history/conversation-1/turns/turn-1/versions',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ answerVersion }) }),
    );
    expect(fetchImpl).toHaveBeenNthCalledWith(
      2, '/api/history/conversation-1/turns/turn-1/selection',
      expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ answerVersionId: 'answer-1' }) }),
    );
  });

  it('fails closed for write errors and distinguishes lost authentication', async () => {
    const authRequired = vi.fn(async () =>
      jsonResponse(401, { error: 'AUTH_REQUIRED', message: 'provider detail' }),
    );
    const conflict = vi.fn(async () =>
      jsonResponse(409, { error: 'HISTORY_CONFLICT', message: 'provider detail' }),
    );
    const malformed = vi.fn(async () => jsonResponse(200, { conversation: null }));

    await expect(
      renameAccountHistoryConversation({
        conversationId: conversation.conversationId,
        title: '新标题',
        fetchImpl: authRequired as typeof fetch,
      }),
    ).resolves.toEqual({ status: 'auth-required' });
    await expect(
      createAccountHistoryConversation({
        conversationId: conversation.conversationId,
        title: conversation.title,
        fetchImpl: conflict as typeof fetch,
      }),
    ).resolves.toEqual({ status: 'error', message: '云端历史保存失败，请重试。' });
    await expect(
      createAccountHistoryConversation({
        conversationId: conversation.conversationId,
        title: conversation.title,
        fetchImpl: malformed as typeof fetch,
      }),
    ).resolves.toEqual({ status: 'error', message: '云端历史保存失败，请重试。' });
  });
});
