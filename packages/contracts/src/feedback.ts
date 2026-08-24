import { z } from 'zod';

const identifierSchema = z
  .string()
  .regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/, '标识符格式无效');

export const feedbackReasonSchema = z.enum([
  '内容错误',
  '依据不足',
  '没有回答问题',
  '难以理解',
  '存在风险',
]);

const feedbackSourceSchema = z
  .object({
    sourceId: identifierSchema,
    title: z.string().trim().min(1).max(500),
    url: z
      .url()
      .refine(
        (value) => value.startsWith('https://') || value.startsWith('http://'),
        '来源链接必须使用 HTTP(S)',
      ),
  })
  .strict();

export const feedbackSubmissionSchema = z
  .object({
    feedbackId: identifierSchema,
    answerId: identifierSchema,
    conversationId: identifierSchema.optional(),
    question: z.string().trim().min(1).max(2000),
    answer: z.string().trim().min(1).max(12000),
    vote: z.enum(['up', 'down']),
    reasons: z.array(feedbackReasonSchema).max(5),
    note: z.string().max(1000),
    sources: z.array(feedbackSourceSchema).max(8),
    modelVersion: z.string().trim().min(1).max(100),
    knowledgeVersion: z.string().regex(/^\d{4}-\d{2}-\d{2}\.\d+$/, '知识版本格式无效'),
    purposeAcknowledged: z.literal(true),
    submittedAt: z.iso.datetime({ offset: true }),
  })
  .strict()
  .superRefine((value, context) => {
    if (new Set(value.reasons).size !== value.reasons.length) {
      context.addIssue({ code: 'custom', path: ['reasons'], message: '反馈原因不能重复' });
    }
    if (value.vote === 'down' && value.reasons.length === 0) {
      context.addIssue({ code: 'custom', path: ['reasons'], message: '点踩反馈至少需要一个原因' });
    }
    if (value.vote === 'up' && value.reasons.length > 0) {
      context.addIssue({ code: 'custom', path: ['reasons'], message: '点赞反馈不能携带点踩原因' });
    }
    if (value.vote === 'up' && value.note.trim().length > 0) {
      context.addIssue({ code: 'custom', path: ['note'], message: '点赞反馈不能携带补充说明' });
    }
  });

export const feedbackSubmitResponseSchema = z
  .object({
    feedbackId: identifierSchema,
    status: z.enum(['submitted', 'already-submitted']),
  })
  .strict();

export const feedbackApiErrorSchema = z
  .object({
    error: z.enum([
      'FEEDBACK_INVALID_REQUEST',
      'AUTH_REQUIRED',
      'FEEDBACK_CONFLICT',
      'FEEDBACK_UNAVAILABLE',
    ]),
    message: z.string().trim().min(1).max(200),
  })
  .strict();

export type FeedbackReason = z.infer<typeof feedbackReasonSchema>;
export type FeedbackSource = z.infer<typeof feedbackSourceSchema>;
export type FeedbackSubmission = z.infer<typeof feedbackSubmissionSchema>;
export type FeedbackSubmitResponse = z.infer<typeof feedbackSubmitResponseSchema>;
export type FeedbackApiError = z.infer<typeof feedbackApiErrorSchema>;
