import { z } from 'zod';

export const DEMO_CHAT_QUESTION = '新手一周练几次力量训练合适？' as const;
export const DEMO_ANSWER_ID = 'training-frequency-v1' as const;

export const demoChatRequestSchema = z
  .object({
    question: z.string().trim().min(1).max(200),
    scenario: z.enum(['success', 'failure']),
  })
  .strict();

export const demoChatErrorSchema = z
  .object({
    error: z.enum(['INVALID_REQUEST', 'UNSUPPORTED_QUESTION']),
    message: z.string().min(1),
  })
  .strict();

export const demoAnswerBlockSchema = z
  .object({
    id: z.enum(['conclusion', 'getting-started', 'adjustment']),
    kind: z.enum(['lead', 'section', 'boundary']),
    title: z.string().min(1).optional(),
    paragraphs: z.array(z.string().min(1)).max(2),
    bullets: z.array(z.string().min(1)).max(4),
  })
  .strict();

export const demoSourceSchema = z
  .object({
    id: z.enum(['who-2020', 'acsm-2009']),
    institution: z.string().min(1),
    title: z.string().min(1),
    publication: z.string().min(1),
    sourceType: z.string().min(1),
    url: z.url(),
    identifier: z.string().min(1),
    supportedClaim: z.string().min(1),
  })
  .strict();

const startEventSchema = z
  .object({
    type: z.literal('answer-start'),
    answerId: z.literal(DEMO_ANSWER_ID),
    evidenceKind: z.literal('static-demo'),
  })
  .strict();

const blockEventSchema = z
  .object({
    type: z.literal('answer-block'),
    answerId: z.literal(DEMO_ANSWER_ID),
    index: z.union([z.literal(0), z.literal(1), z.literal(2)]),
    block: demoAnswerBlockSchema,
  })
  .strict();

const sourcesEventSchema = z
  .object({
    type: z.literal('answer-sources'),
    answerId: z.literal(DEMO_ANSWER_ID),
    sources: z.tuple([demoSourceSchema, demoSourceSchema]),
  })
  .strict();

const completeEventSchema = z
  .object({
    type: z.literal('answer-complete'),
    answerId: z.literal(DEMO_ANSWER_ID),
  })
  .strict();

const errorEventSchema = z
  .object({
    type: z.literal('answer-error'),
    answerId: z.literal(DEMO_ANSWER_ID),
    code: z.literal('DEMO_STREAM_INTERRUPTED'),
    message: z.literal('本地演示流已中断，请重试。'),
  })
  .strict();

export const demoChatEventSchema = z.discriminatedUnion('type', [
  startEventSchema,
  blockEventSchema,
  sourcesEventSchema,
  completeEventSchema,
  errorEventSchema,
]);

export type DemoChatRequest = z.infer<typeof demoChatRequestSchema>;
export type DemoChatError = z.infer<typeof demoChatErrorSchema>;
export type DemoAnswerBlock = z.infer<typeof demoAnswerBlockSchema>;
export type DemoSource = z.infer<typeof demoSourceSchema>;
export type DemoChatEvent = z.infer<typeof demoChatEventSchema>;
