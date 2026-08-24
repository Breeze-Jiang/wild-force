import { z } from 'zod';

const identifierSchema = z
  .string()
  .regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/, '标识符格式无效');

const sourceKindSchema = z.enum([
  'reviewed-knowledge',
  'model-supplement',
  'safety-boundary',
]);

const answerIdSchema = identifierSchema;

const historyTurnSchema = z
  .object({
    question: z.string().trim().min(1).max(2000),
    answer: z.string().trim().min(1).max(12000),
  })
  .strict();

export const liveChatRequestSchema = z
  .object({
    question: z.string().trim().min(1).max(2000),
    conversationId: identifierSchema.optional(),
    modelId: identifierSchema.optional(),
    clientRequestId: identifierSchema,
    history: z.array(historyTurnSchema).max(6).optional(),
    regeneration: z.object({
      conversationId: identifierSchema,
      turnId: identifierSchema,
    }).strict().optional(),
  })
  .strict()
  .superRefine((value, context) => {
    if (!value.regeneration) return;
    if (!value.conversationId || value.conversationId !== value.regeneration.conversationId) {
      context.addIssue({
        code: 'custom',
        path: ['regeneration', 'conversationId'],
        message: '重新生成必须引用当前会话',
      });
    }
  });

const statusEventSchema = z
  .object({
    type: z.literal('status'),
    answerId: answerIdSchema,
    clientRequestId: identifierSchema,
    kind: z.enum(['retrieving', 'composing', 'safety-boundary']),
    message: z.string().min(1).max(200),
  })
  .strict();

const deltaEventSchema = z
  .object({
    type: z.literal('delta'),
    answerId: answerIdSchema,
    clientRequestId: identifierSchema,
    sequence: z.number().int().nonnegative(),
    text: z.string().min(1).max(4000),
    sourceKind: sourceKindSchema,
  })
  .strict();

export const liveChatCitationSchema = z
  .object({
    sourceId: identifierSchema,
    institution: z.string().min(1).max(200),
    title: z.string().min(1).max(500),
    url: z.url(),
    supportedClaim: z.string().min(1).max(1000),
  })
  .strict();

const referenceMediaSchema = z
  .object({
    mediaId: identifierSchema,
    creatorName: z.string().trim().min(1).max(200),
    title: z.string().trim().min(1).max(500),
    summaryZh: z.string().trim().min(1).max(1000),
    purpose: z.string().trim().min(1).max(200),
    originalUrl: z
      .url()
      .refine(
        (value) => value.startsWith('https://') || value.startsWith('http://'),
        '媒体链接必须使用 HTTP(S)',
      ),
    playbackMode: z.literal('external-original'),
    conflictState: z.enum(['aligned', 'different', 'not-applicable']),
  })
  .strict();

const referenceMediaEventSchema = z
  .object({
    type: z.literal('reference-media'),
    answerId: answerIdSchema,
    clientRequestId: identifierSchema,
    media: referenceMediaSchema,
  })
  .strict();

const citationEventSchema = z
  .object({
    type: z.literal('citation'),
    answerId: answerIdSchema,
    clientRequestId: identifierSchema,
    source: liveChatCitationSchema,
  })
  .strict();

export const liveAnswerMetadataSchema = z
  .object({
    modelVersion: z.string().trim().min(1).max(100),
    knowledgeVersion: z.string().regex(/^\d{4}-\d{2}-\d{2}\.\d+$/, '知识版本格式无效'),
  })
  .strict();

const doneEventSchema = z
  .object({
    type: z.literal('done'),
    answerId: answerIdSchema,
    clientRequestId: identifierSchema,
    outcome: z.enum([
      'answered',
      'model-supplement',
      'medical-safety-boundary',
      'insufficient-evidence',
    ]),
    metadata: liveAnswerMetadataSchema.optional(),
  })
  .strict();

const errorEventSchema = z
  .object({
    type: z.literal('error'),
    answerId: answerIdSchema,
    clientRequestId: identifierSchema,
    code: z.enum([
      'INVALID_CITATION',
      'MODEL_UNAVAILABLE',
      'MODEL_TIMEOUT',
      'MODEL_INVALID_RESPONSE',
      'KNOWLEDGE_UNAVAILABLE',
      'ANSWER_TIMEOUT',
      'AUTH_UNAVAILABLE',
      'QUOTA_EXCEEDED',
    ]),
    message: z.string().min(1).max(300),
  })
  .strict();

export const liveChatEventSchema = z.discriminatedUnion('type', [
  statusEventSchema,
  deltaEventSchema,
  citationEventSchema,
  referenceMediaEventSchema,
  doneEventSchema,
  errorEventSchema,
]);

export const liveChatErrorSchema = z
  .object({
    error: z.enum([
      'INVALID_REQUEST',
      'MODEL_UNAVAILABLE',
      'MODEL_TIMEOUT',
      'MODEL_INVALID_RESPONSE',
      'KNOWLEDGE_UNAVAILABLE',
      'ANSWER_TIMEOUT',
      'AUTH_UNAVAILABLE',
      'AUTH_REQUIRED',
      'QUOTA_EXCEEDED',
      'HISTORY_VERSION_LIMIT',
    ]),
    message: z.string().min(1).max(300),
  })
  .strict();

export type LiveChatRequest = z.infer<typeof liveChatRequestSchema>;
export type LiveChatEvent = z.infer<typeof liveChatEventSchema>;
export type LiveChatError = z.infer<typeof liveChatErrorSchema>;
export type LiveChatSourceKind = z.infer<typeof sourceKindSchema>;
export type LiveChatCitation = z.infer<typeof liveChatCitationSchema>;
export type LiveChatReferenceMedia = z.infer<typeof referenceMediaSchema>;
export type LiveChatHistoryTurn = z.infer<typeof historyTurnSchema>;
export type LiveAnswerMetadata = z.infer<typeof liveAnswerMetadataSchema>;
