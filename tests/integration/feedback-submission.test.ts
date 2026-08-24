import { describe, expect, it } from 'vitest';
import { buildPageMemoryFeedbackSubmission } from '../../apps/web/src/features/formal-shell/feedback-submission';

const baseInput = {
  feedbackId: 'feedback-1',
  answerId: 'answer-1',
  conversationId: 'conversation-1',
  question: '新手一周练几次力量训练合适？',
  answer: '健康成年新手可以从每周两到三次全身力量训练开始。',
  citations: [
    {
      sourceId: 'source-1',
      institution: 'ACSM',
      title: 'Progression Models in Resistance Training',
      url: 'https://pubmed.ncbi.nlm.nih.gov/19204579/',
      supportedClaim: '新手可以从每周两到三次力量训练开始。',
    },
  ],
  modelVersion: 'qwen-plus-runtime',
  knowledgeVersion: '2026-08-07.1',
  submittedAt: '2026-08-10T10:00:00+08:00',
} as const;

describe('buildPageMemoryFeedbackSubmission', () => {
  it('maps a down-vote and live citations into the strict feedback contract', () => {
    const submission = buildPageMemoryFeedbackSubmission({
      ...baseInput,
      vote: 'down',
      reasons: ['依据不足', '难以理解'],
      note: '希望说明适用人群。',
      purposeAcknowledged: true,
    });

    expect(submission).toEqual({
      feedbackId: 'feedback-1',
      answerId: 'answer-1',
      conversationId: 'conversation-1',
      question: baseInput.question,
      answer: baseInput.answer,
      vote: 'down',
      reasons: ['依据不足', '难以理解'],
      note: '希望说明适用人群。',
      sources: [
        {
          sourceId: 'source-1',
          title: 'Progression Models in Resistance Training',
          url: 'https://pubmed.ncbi.nlm.nih.gov/19204579/',
        },
      ],
      modelVersion: 'qwen-plus-runtime',
      knowledgeVersion: '2026-08-07.1',
      purposeAcknowledged: true,
      submittedAt: '2026-08-10T10:00:00+08:00',
    });
  });

  it('builds a positive vote without down-vote metadata', () => {
    const submission = buildPageMemoryFeedbackSubmission({
      ...baseInput,
      vote: 'up',
      reasons: [],
      note: '',
      purposeAcknowledged: true,
    });

    expect(submission.vote).toBe('up');
    expect(submission.reasons).toEqual([]);
    expect(submission.note).toBe('');
  });

  it('rejects submission before the user acknowledges its purpose', () => {
    expect(() =>
      buildPageMemoryFeedbackSubmission({
        ...baseInput,
        vote: 'down',
        reasons: ['内容错误'],
        note: '',
        purposeAcknowledged: false,
      }),
    ).toThrow();
  });

  it('rejects a down-vote without an approved reason', () => {
    expect(() =>
      buildPageMemoryFeedbackSubmission({
        ...baseInput,
        vote: 'down',
        reasons: [],
        note: '',
        purposeAcknowledged: true,
      }),
    ).toThrow();
  });

  it('rejects malformed versions and unsafe citation links at the builder boundary', () => {
    expect(() =>
      buildPageMemoryFeedbackSubmission({
        ...baseInput,
        vote: 'up',
        reasons: [],
        note: '',
        purposeAcknowledged: true,
        modelVersion: '',
      }),
    ).toThrow();
    expect(() =>
      buildPageMemoryFeedbackSubmission({
        ...baseInput,
        vote: 'up',
        reasons: [],
        note: '',
        purposeAcknowledged: true,
        knowledgeVersion: 'latest',
      }),
    ).toThrow();
    expect(() =>
      buildPageMemoryFeedbackSubmission({
        ...baseInput,
        vote: 'up',
        reasons: [],
        note: '',
        purposeAcknowledged: true,
        citations: [{ ...baseInput.citations[0], url: 'javascript:alert(1)' }],
      }),
    ).toThrow();
  });

  it('does not silently drop malformed conversation metadata or duplicate reasons', () => {
    expect(() =>
      buildPageMemoryFeedbackSubmission({
        ...baseInput,
        conversationId: '',
        vote: 'up',
        reasons: [],
        note: '',
        purposeAcknowledged: true,
      }),
    ).toThrow();
    expect(() =>
      buildPageMemoryFeedbackSubmission({
        ...baseInput,
        vote: 'down',
        reasons: ['内容错误', '内容错误'],
        note: '',
        purposeAcknowledged: true,
      }),
    ).toThrow();
  });
});
