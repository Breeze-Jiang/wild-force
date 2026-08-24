import { describe, expect, it } from 'vitest';
import { buildPageMemoryFeedbackSubmission } from '../../apps/web/src/features/formal-shell/feedback-submission';
import {
  ensureDemoAccountSession,
  findDemoFeedback,
  signOutDemoAccount,
  submitDemoFeedback,
} from '../../apps/web/src/features/formal-shell/demo-account-runtime';

const submittedAt = '2026-08-11T01:30:00.000Z';

describe('demo account feedback adapter', () => {
  it('writes account feedback through the provider-neutral service', async () => {
    await ensureDemoAccountSession();
    const submission = buildPageMemoryFeedbackSubmission({
      feedbackId: 'feedback-demo-runtime',
      answerId: 'answer-demo-runtime',
      question: '新手一周练几次？',
      answer: '可以从每周两次开始。',
      vote: 'up',
      reasons: [],
      note: '',
      citations: [],
      modelVersion: 'fake-model-1',
      knowledgeVersion: '2026-08-07.1',
      purposeAcknowledged: true,
      submittedAt,
    });

    const saved = await submitDemoFeedback(submission);
    expect(saved.accountId).toBe('account-demo');
    expect(await findDemoFeedback(submission.feedbackId)).toMatchObject({
      accountId: 'account-demo',
      submission: { feedbackId: submission.feedbackId },
    });
  });

  it('keeps the guest boundary closed', async () => {
    signOutDemoAccount();
    const submission = buildPageMemoryFeedbackSubmission({
      feedbackId: 'feedback-demo-guest',
      answerId: 'answer-demo-guest',
      question: '游客反馈',
      answer: '仅供本地验证。',
      vote: 'up',
      reasons: [],
      note: '',
      citations: [],
      modelVersion: 'fake-model-1',
      knowledgeVersion: '2026-08-07.1',
      purposeAcknowledged: true,
      submittedAt,
    });

    await expect(submitDemoFeedback(submission)).rejects.toMatchObject({
      code: 'unauthorized',
    });
    expect(await findDemoFeedback(submission.feedbackId)).toBeNull();
  });
});
