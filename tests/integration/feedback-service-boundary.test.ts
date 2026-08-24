import { describe, expect, it } from 'vitest';
import { createInMemoryFeedbackRepositories } from '@wild-force/feedback/repository';
import { createFeedbackService } from '@wild-force/feedback/service';
import { buildPageMemoryFeedbackSubmission } from '../../apps/web/src/features/formal-shell/feedback-submission';

function pageSubmission(feedbackId = 'feedback-integration-1') {
  return buildPageMemoryFeedbackSubmission({
    feedbackId,
    answerId: 'answer-integration-1',
    conversationId: 'conversation-integration-1',
    question: '新手一周练几次力量训练？',
    answer: '健康成年新手通常可以从每周 2–3 次开始。',
    vote: 'down',
    reasons: ['依据不足'],
    note: '希望补充训练量说明。',
    citations: [{
      sourceId: 'source-acsm',
      institution: 'ACSM',
      title: 'Progression Models in Resistance Training',
      url: 'https://example.com/acsm',
      supportedClaim: '健康成年新手可以规律、渐进地训练。',
    }],
    modelVersion: 'fake-model-1',
    knowledgeVersion: '2026-08-07.1',
    purposeAcknowledged: true,
    submittedAt: '2026-08-10T10:00:00.000Z',
  });
}

describe('page feedback to provider-neutral service boundary', () => {
  it('accepts the validated page payload for an account actor and writes an audit', async () => {
    const repositories = createInMemoryFeedbackRepositories();
    const service = createFeedbackService(repositories, () => '2026-08-10T10:00:00.000Z');
    const submission = pageSubmission();

    const saved = await service.submit({
      actor: { kind: 'account', accountId: 'account-1', sessionId: 'session-1' },
      submission,
    });

    expect(saved.submission).toEqual(submission);
    expect(await repositories.audits.findByFeedbackId(submission.feedbackId)).toMatchObject({
      feedbackId: submission.feedbackId,
      accountId: 'account-1',
      action: 'submitted',
    });
  });

  it('keeps the same payload out of the repository for a guest actor', async () => {
    const repositories = createInMemoryFeedbackRepositories();
    const service = createFeedbackService(repositories);
    const submission = pageSubmission('feedback-guest-1');

    await expect(service.submit({ actor: { kind: 'guest' }, submission })).rejects.toMatchObject({
      code: 'unauthorized',
    });
    expect(await repositories.feedbacks.findById(submission.feedbackId)).toBeNull();
  });
});
