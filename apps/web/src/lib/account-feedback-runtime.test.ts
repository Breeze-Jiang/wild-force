import { describe, expect, it, vi } from 'vitest';
import { createInMemoryFeedbackRepositories } from '@wild-force/feedback/repository';
import { createFeedbackService } from '@wild-force/feedback/service';
import {
  handleAccountFeedbackSubmit,
  type AccountFeedbackRuntime,
} from './account-feedback-runtime';

const submittedAt = '2026-08-12T10:00:00.000Z';

function submission(overrides: Record<string, unknown> = {}) {
  return {
    feedbackId: 'feedback-route-1',
    answerId: 'answer-route-1',
    conversationId: 'conversation-route-1',
    question: '新手一周练几次力量训练？',
    answer: '健康成年新手通常可以从每周 2 至 3 次开始。',
    vote: 'down',
    reasons: ['依据不足'],
    note: '希望补充训练量说明。',
    sources: [{ sourceId: 'source-acsm', title: 'ACSM position stand', url: 'https://example.com/acsm' }],
    modelVersion: 'qwen-test',
    knowledgeVersion: '2026-08-07.1',
    purposeAcknowledged: true,
    submittedAt,
    ...overrides,
  };
}

function runtime(accountId = 'account-1') {
  const repositories = createInMemoryFeedbackRepositories();
  const getSession = vi.fn(async ({ headers }: { headers: Headers }) => {
    expect([...headers.keys()]).toEqual(['cookie']);
    return {
      session: { id: 'session-1', userId: accountId },
      user: { id: accountId },
    };
  });
  return {
    repositories,
    getSession,
    value: {
      status: 'ready',
      sessionReader: { api: { getSession } },
      feedbackService: createFeedbackService(repositories),
      feedbackRepository: repositories.feedbacks,
    } satisfies AccountFeedbackRuntime,
  };
}

function request(body: unknown, headers: Record<string, string> = {}) {
  return new Request('http://localhost/api/feedback', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: 'better-auth.session=valid', ...headers },
    body: JSON.stringify(body),
  });
}

describe('account feedback runtime', () => {
  it('rejects malformed input before session or storage work', async () => {
    const target = runtime();
    const response = await handleAccountFeedbackSubmit(
      request({ ...submission(), accountId: 'spoofed-account' }),
      target.value,
    );

    expect(response.status).toBe(400);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({
      error: 'FEEDBACK_INVALID_REQUEST',
      message: '反馈请求格式无效。',
    });
    expect(target.getSession).not.toHaveBeenCalled();
    expect(await target.repositories.feedbacks.findById('feedback-route-1')).toBeNull();
  });

  it('requires an active Cookie Session', async () => {
    const target = runtime();
    target.getSession.mockResolvedValueOnce(null as never);
    const response = await handleAccountFeedbackSubmit(request(submission()), target.value);

    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ error: 'AUTH_REQUIRED' });
    expect(await target.repositories.feedbacks.findById('feedback-route-1')).toBeNull();
  });

  it('atomically submits for the server-resolved account', async () => {
    const target = runtime('server-account');
    const response = await handleAccountFeedbackSubmit(request(submission()), target.value, {
      now: () => submittedAt,
    });

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ feedbackId: 'feedback-route-1', status: 'submitted' });
    expect(await target.repositories.feedbacks.findByIdForAccount('server-account', 'feedback-route-1')).toMatchObject({
      accountId: 'server-account',
    });
    expect(await target.repositories.audits.findByFeedbackId('feedback-route-1')).toMatchObject({
      accountId: 'server-account', action: 'submitted',
    });
  });

  it('returns idempotent success only for the same account and exact submission', async () => {
    const target = runtime();
    const first = await handleAccountFeedbackSubmit(request(submission()), target.value, { now: () => submittedAt });
    const repeated = await handleAccountFeedbackSubmit(request(submission()), target.value, { now: () => submittedAt });
    const conflict = await handleAccountFeedbackSubmit(
      request(submission({ note: '不同内容。' })),
      target.value,
      { now: () => submittedAt },
    );

    expect(first.status).toBe(201);
    expect(repeated.status).toBe(200);
    expect(await repeated.json()).toEqual({ feedbackId: 'feedback-route-1', status: 'already-submitted' });
    expect(conflict.status).toBe(409);
    expect(await conflict.json()).toMatchObject({ error: 'FEEDBACK_CONFLICT' });
  });

  it('treats equivalent ISO offsets as the same submission after database normalization', async () => {
    const target = runtime();
    const offsetSubmission = submission({ submittedAt: '2026-08-12T18:00:00+08:00' });
    expect((await handleAccountFeedbackSubmit(request(offsetSubmission), target.value, { now: () => submittedAt })).status).toBe(201);
    expect((await handleAccountFeedbackSubmit(request(submission()), target.value, { now: () => submittedAt })).status).toBe(200);
  });

  it('fails closed when runtime, session or storage is unavailable', async () => {
    const disabled = await handleAccountFeedbackSubmit(request(submission()), { status: 'disabled' });
    expect(disabled.status).toBe(503);

    const target = runtime();
    target.getSession.mockRejectedValueOnce(new Error('session unavailable'));
    expect((await handleAccountFeedbackSubmit(request(submission()), target.value)).status).toBe(503);

    const failingRuntime: AccountFeedbackRuntime = {
      ...target.value,
      feedbackService: { submit: async () => { throw new Error('storage unavailable'); } },
    };
    expect((await handleAccountFeedbackSubmit(request(submission({ feedbackId: 'feedback-route-2' })), failingRuntime)).status).toBe(503);
  });
});
