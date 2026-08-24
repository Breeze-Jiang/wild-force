import { describe, expect, it } from 'vitest';
import { feedbackSubmissionSchema } from './feedback';

const base = {
  feedbackId: 'feedback-1',
  answerId: 'answer-1',
  conversationId: 'conversation-1',
  question: '新手一周练几次力量训练？',
  answer: '通常可以从每周两到三次开始，并安排恢复时间。',
  vote: 'up' as const,
  reasons: [],
  note: '',
  sources: [
    {
      sourceId: 'source-1',
      title: 'Strength Training Guidelines',
      url: 'https://example.org/strength-training',
    },
  ],
  modelVersion: 'model-demo-1',
  knowledgeVersion: '2026-08-07.1',
  purposeAcknowledged: true as const,
  submittedAt: '2026-08-10T00:00:00.000Z',
};

describe('feedback submission contract', () => {
  it('accepts a complete positive vote with reviewed context', () => {
    expect(feedbackSubmissionSchema.parse(base)).toEqual(base);
  });

  it('requires at least one reason for a negative vote', () => {
    expect(() => feedbackSubmissionSchema.parse({ ...base, vote: 'down' })).toThrow();
    expect(
      feedbackSubmissionSchema.parse({
        ...base,
        vote: 'down',
        reasons: ['依据不足'],
        note: '请补充适用范围',
      }),
    ).toMatchObject({ vote: 'down', reasons: ['依据不足'] });
  });

  it('does not allow positive votes to carry negative reasons or notes', () => {
    expect(() => feedbackSubmissionSchema.parse({ ...base, reasons: ['内容错误'] })).toThrow();
    expect(() => feedbackSubmissionSchema.parse({ ...base, note: '需要改进' })).toThrow();
  });

  it('fails closed for missing purpose acknowledgement, unsafe sources and unknown fields', () => {
    expect(() => feedbackSubmissionSchema.parse({ ...base, purposeAcknowledged: false })).toThrow();
    expect(() =>
      feedbackSubmissionSchema.parse({
        ...base,
        sources: [{ ...base.sources[0], url: 'javascript:alert(1)' }],
      }),
    ).toThrow();
    expect(() => feedbackSubmissionSchema.parse({ ...base, internalUserId: 'user-1' })).toThrow();
  });

  it('caps user-controlled text and source counts', () => {
    expect(() => feedbackSubmissionSchema.parse({ ...base, note: 'x'.repeat(1001) })).toThrow();
    expect(() =>
      feedbackSubmissionSchema.parse({
        ...base,
        sources: Array.from({ length: 9 }, (_, index) => ({
          ...base.sources[0],
          sourceId: `source-${index}`,
        })),
      }),
    ).toThrow();
  });
});
