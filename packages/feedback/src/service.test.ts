import { describe, expect, it } from 'vitest';
import type { FeedbackSubmission } from '@wild-force/contracts/feedback';
import { createInMemoryFeedbackRepositories } from './repository';
import { createFeedbackService } from './service';

const submission: FeedbackSubmission = {
  feedbackId: 'feedback-service-1',
  answerId: 'answer-1',
  question: '力量训练后一定要喝蛋白粉吗？',
  answer: '不一定，优先保证整体蛋白质和正常饮食。',
  vote: 'up',
  reasons: [],
  note: '',
  sources: [],
  modelVersion: 'fake-model-1',
  knowledgeVersion: '2026-08-07.1',
  purposeAcknowledged: true,
  submittedAt: '2026-08-10T10:00:00.000Z',
};

describe('feedback service', () => {
  it('rejects guests before the repository boundary', async () => {
    const repositories = createInMemoryFeedbackRepositories();
    const service = createFeedbackService(repositories, () => '2026-08-10T10:00:00.000Z');
    await expect(service.submit({ actor: { kind: 'guest' }, submission })).rejects.toMatchObject({ code: 'unauthorized' });
    expect(await repositories.feedbacks.findById(submission.feedbackId)).toBeNull();
  });

  it('requires explicit purpose acknowledgement through the contract', async () => {
    const repositories = createInMemoryFeedbackRepositories();
    const service = createFeedbackService(repositories, () => '2026-08-10T10:00:00.000Z');
    await expect(service.submit({
      actor: { kind: 'account', accountId: 'account-1', sessionId: 'session-1' },
      submission: { ...submission, purposeAcknowledged: false as never },
    })).rejects.toMatchObject({ code: 'invalid-submission' });
  });

  it('writes account feedback and an audit record together', async () => {
    const repositories = createInMemoryFeedbackRepositories();
    const service = createFeedbackService(repositories, () => '2026-08-10T10:00:00.000Z');
    const saved = await service.submit({
      actor: { kind: 'account', accountId: 'account-1', sessionId: 'session-1' },
      submission,
    });
    expect(saved.accountId).toBe('account-1');
    expect(await repositories.audits.findByFeedbackId(submission.feedbackId)).toMatchObject({
      accountId: 'account-1', action: 'submitted',
    });
  });

  it('leaves no record when the audit side fails', async () => {
    const repositories = createInMemoryFeedbackRepositories({ failAuditForFeedbackId: submission.feedbackId });
    const service = createFeedbackService(repositories, () => '2026-08-10T10:00:00.000Z');
    await expect(service.submit({
      actor: { kind: 'account', accountId: 'account-1', sessionId: 'session-1' },
      submission,
    })).rejects.toMatchObject({ code: 'audit-failure' });
    expect(await repositories.feedbacks.findById(submission.feedbackId)).toBeNull();
  });
});
