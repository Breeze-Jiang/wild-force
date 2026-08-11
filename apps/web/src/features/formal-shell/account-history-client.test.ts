import { describe, expect, it, vi } from 'vitest';
import { readAccountHistory } from './account-history-client';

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
      status: 'remote-readonly',
      conversations: [conversation],
    });
    expect(fetchImpl).toHaveBeenCalledWith('/api/history', {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { accept: 'application/json' },
      signal: undefined,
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
});
