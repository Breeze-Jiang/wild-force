import { describe, expect, it, vi } from 'vitest';
import { submitAccountFeedback } from './account-feedback-client';

const submission = {
  feedbackId: 'feedback-client-1',
  answerId: 'answer-client-1',
  question: '新手一周练几次？',
  answer: '通常可从每周 2 至 3 次开始。',
  vote: 'up' as const,
  reasons: [],
  note: '',
  sources: [],
  modelVersion: 'qwen-test',
  knowledgeVersion: '2026-08-07.1',
  purposeAcknowledged: true as const,
  submittedAt: '2026-08-12T10:00:00.000Z',
};

describe('account feedback client', () => {
  it('posts the exact validated payload with same-origin credentials', async () => {
    const fetchImpl = vi.fn(async () => Response.json(
      { feedbackId: submission.feedbackId, status: 'submitted' },
      { status: 201 },
    ));
    const result = await submitAccountFeedback(submission, { fetchImpl });

    expect(result).toEqual({ status: 'success', duplicate: false });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl).toHaveBeenCalledWith('/api/feedback', expect.objectContaining({
      method: 'POST', credentials: 'same-origin', cache: 'no-store', body: JSON.stringify(submission),
    }));
  });

  it('accepts an idempotent duplicate without changing the feedback id', async () => {
    const fetchImpl = vi.fn(async () => Response.json(
      { feedbackId: submission.feedbackId, status: 'already-submitted' },
      { status: 200 },
    ));
    await expect(submitAccountFeedback(submission, { fetchImpl })).resolves.toEqual({
      status: 'success', duplicate: true,
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('classifies auth, conflict, service, malformed and network failures', async () => {
    const cases = [
      [401, 'AUTH_REQUIRED', 'auth-required'],
      [409, 'FEEDBACK_CONFLICT', 'conflict'],
      [503, 'FEEDBACK_UNAVAILABLE', 'unavailable'],
      [400, 'FEEDBACK_INVALID_REQUEST', 'invalid'],
    ] as const;
    for (const [status, error, expected] of cases) {
      const result = await submitAccountFeedback(submission, {
        fetchImpl: async () => Response.json({ error, message: '测试错误' }, { status }),
      });
      expect(result.status).toBe(expected);
    }
    await expect(submitAccountFeedback(submission, {
      fetchImpl: async () => { throw new Error('offline'); },
    })).resolves.toMatchObject({ status: 'unavailable' });
    await expect(submitAccountFeedback(submission, {
      fetchImpl: async () => new Response('not-json', { status: 201 }),
    })).resolves.toMatchObject({ status: 'unavailable' });
  });
});

