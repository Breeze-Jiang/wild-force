import { describe, expect, it } from 'vitest';
import {
  DEMO_ANSWER_ID,
  DEMO_CHAT_QUESTION,
  demoChatEventSchema,
  demoChatRequestSchema,
} from './demo-chat';

const block = {
  id: 'conclusion',
  kind: 'lead',
  paragraphs: ['结论', '解释'],
  bullets: [],
} as const;

const source = {
  id: 'who-2020',
  institution: 'World Health Organization',
  title: 'WHO guidelines on physical activity and sedentary behaviour',
  publication: '25 November 2020',
  sourceType: 'public-health guideline',
  url: 'https://www.who.int/publications/i/item/9789240015128',
  identifier: 'ISBN 9789240015128',
  supportedClaim: '成年人每周至少两天进行主要肌群强化活动。',
} as const;

describe('demoChatRequestSchema', () => {
  it('trims and accepts the exact strict request shape', () => {
    expect(
      demoChatRequestSchema.parse({
        question: ` ${DEMO_CHAT_QUESTION} `,
        scenario: 'success',
      }),
    ).toEqual({ question: DEMO_CHAT_QUESTION, scenario: 'success' });
  });

  it.each([
    {},
    { question: '', scenario: 'success' },
    { question: DEMO_CHAT_QUESTION, scenario: 'other' },
    { question: DEMO_CHAT_QUESTION, scenario: 'success', secret: true },
  ])('rejects invalid or unknown request fields: %j', (value) => {
    expect(demoChatRequestSchema.safeParse(value).success).toBe(false);
  });
});

describe('demoChatEventSchema', () => {
  it.each([
    {
      type: 'answer-start',
      answerId: DEMO_ANSWER_ID,
      evidenceKind: 'static-demo',
    },
    { type: 'answer-block', answerId: DEMO_ANSWER_ID, index: 0, block },
    {
      type: 'answer-sources',
      answerId: DEMO_ANSWER_ID,
      sources: [source, { ...source, id: 'acsm-2009' }],
    },
    { type: 'answer-complete', answerId: DEMO_ANSWER_ID },
    {
      type: 'answer-error',
      answerId: DEMO_ANSWER_ID,
      code: 'DEMO_STREAM_INTERRUPTED',
      message: '本地演示流已中断，请重试。',
    },
  ])('accepts event variant %j', (event) => {
    expect(demoChatEventSchema.safeParse(event).success).toBe(true);
  });

  it('rejects unknown event fields and types', () => {
    expect(
      demoChatEventSchema.safeParse({
        type: 'answer-complete',
        answerId: DEMO_ANSWER_ID,
        html: '<script>alert(1)</script>',
      }).success,
    ).toBe(false);
    expect(demoChatEventSchema.safeParse({ type: 'token' }).success).toBe(
      false,
    );
    expect(
      demoChatEventSchema.safeParse({
        type: 'answer-block',
        answerId: DEMO_ANSWER_ID,
        index: 0,
        block: { ...block, html: '<b>untrusted</b>' },
      }).success,
    ).toBe(false);
    expect(
      demoChatEventSchema.safeParse({
        type: 'answer-sources',
        answerId: DEMO_ANSWER_ID,
        sources: [source, { ...source, id: 'acsm-2009', secret: true }],
      }).success,
    ).toBe(false);
  });
});
