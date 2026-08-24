import { z } from 'zod';
import {
  liveChatCitationSchema,
  liveAnswerMetadataSchema,
} from './live-chat';

const identifierSchema = z
  .string()
  .regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/, '标识符格式无效');

const timestampSchema = z.iso.datetime({ offset: true });

const answerOutcomeSchema = z.enum([
  'answered',
  'model-supplement',
  'medical-safety-boundary',
  'insufficient-evidence',
]);

export const answerVersionContentSchema = z
  .object({
    answerVersionId: identifierSchema,
    answer: z.string().trim().min(1).max(12000),
    citations: z.array(liveChatCitationSchema).max(8),
    outcome: answerOutcomeSchema,
    metadata: liveAnswerMetadataSchema.optional(),
  })
  .strict();

export const answerVersionSchema = answerVersionContentSchema
  .extend({
    ordinal: z.number().int().min(0).max(9),
    createdAt: timestampSchema,
  })
  .strict();

/** Payload accepted by service/repository writes before the ordinal is assigned. */
export const answerVersionWriteSchema = answerVersionContentSchema
  .extend({ createdAt: timestampSchema })
  .strict();

export const conversationTurnSchema = z
  .object({
    turnId: identifierSchema,
    question: z.string().trim().min(1).max(2000),
    answerVersions: z.array(answerVersionSchema).min(1).max(10),
    selectedAnswerVersionId: identifierSchema,
    createdAt: timestampSchema,
  })
  .strict()
  .superRefine((value, context) => {
    const versionIds = value.answerVersions.map((version) => version.answerVersionId);
    if (new Set(versionIds).size !== versionIds.length) {
      context.addIssue({ code: 'custom', path: ['answerVersions'], message: '回答版本不能重复' });
    }
    const ordinals = value.answerVersions.map((version) => version.ordinal);
    if (new Set(ordinals).size !== ordinals.length) {
      context.addIssue({ code: 'custom', path: ['answerVersions'], message: '回答版本顺序不能重复' });
    }
    if (!versionIds.includes(value.selectedAnswerVersionId)) {
      context.addIssue({
        code: 'custom',
        path: ['selectedAnswerVersionId'],
        message: '当前回答版本必须存在',
      });
    }
  });

export const conversationRecordSchema = z
  .object({
    conversationId: identifierSchema,
    accountId: identifierSchema,
    title: z.string().trim().min(1).max(200),
    status: z.enum(['active', 'deleted']),
    createdAt: timestampSchema,
    updatedAt: timestampSchema,
    deletedAt: timestampSchema.nullable(),
    turns: z.array(conversationTurnSchema).max(100),
  })
  .strict()
  .superRefine((value, context) => {
    const createdAt = Date.parse(value.createdAt);
    const updatedAt = Date.parse(value.updatedAt);
    if (updatedAt < createdAt) {
      context.addIssue({ code: 'custom', path: ['updatedAt'], message: '会话更新时间不能早于创建时间' });
    }
    if (value.status === 'active' && value.deletedAt !== null) {
      context.addIssue({ code: 'custom', path: ['deletedAt'], message: '活动会话不能有删除时间' });
    }
    if (value.status === 'deleted' && value.deletedAt === null) {
      context.addIssue({ code: 'custom', path: ['deletedAt'], message: '已删除会话必须有删除时间' });
    }
    if (value.deletedAt !== null && Date.parse(value.deletedAt) !== updatedAt) {
      context.addIssue({ code: 'custom', path: ['deletedAt'], message: '删除时间必须与最后更新时间一致' });
    }
    if (value.turns.some((turn) => {
      const turnTime = Date.parse(turn.createdAt);
      return turnTime < createdAt || turnTime > updatedAt || turn.answerVersions.some((version) => {
        const versionTime = Date.parse(version.createdAt);
        return versionTime < turnTime || versionTime > updatedAt;
      });
    })) {
      context.addIssue({ code: 'custom', path: ['turns'], message: '会话轮次时间超出会话生命周期' });
    }
    const turnIds = value.turns.map((turn) => turn.turnId);
    if (new Set(turnIds).size !== turnIds.length) {
      context.addIssue({ code: 'custom', path: ['turns'], message: '会话轮次不能重复' });
    }
  });

export type ConversationTurn = z.infer<typeof conversationTurnSchema>;
export type AnswerVersion = z.infer<typeof answerVersionSchema>;
export type ConversationRecord = z.infer<typeof conversationRecordSchema>;

export const historyCreateRequestSchema = z
  .object({
    conversationId: identifierSchema,
    title: z.string().trim().min(1).max(200),
  })
  .strict();

export const historyAppendTurnRequestSchema = z
  .object({
    turn: z.object({
      turnId: identifierSchema,
      question: z.string().trim().min(1).max(2000),
      answerVersion: answerVersionContentSchema,
    }).strict(),
  })
  .strict();

export const historyAppendVersionRequestSchema = z
  .object({ answerVersion: answerVersionContentSchema })
  .strict();

export const historySelectVersionRequestSchema = z
  .object({ answerVersionId: identifierSchema })
  .strict();

export const historyRenameRequestSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
  })
  .strict();

export const historyMutationResponseSchema = z
  .object({
    conversation: conversationRecordSchema,
  })
  .strict();

export const historyListResponseSchema = z
  .object({
    conversations: z.array(conversationRecordSchema).max(100),
  })
  .strict();

export const historyApiErrorSchema = z
  .object({
    error: z.enum([
      'HISTORY_INVALID_REQUEST',
      'AUTH_REQUIRED',
      'HISTORY_NOT_FOUND',
      'HISTORY_CONFLICT',
      'HISTORY_VERSION_LIMIT',
      'HISTORY_UNAVAILABLE',
    ]),
    message: z.string().trim().min(1).max(200),
  })
  .strict();

export type HistoryListResponse = z.infer<typeof historyListResponseSchema>;
export type HistoryApiError = z.infer<typeof historyApiErrorSchema>;
export type HistoryCreateRequest = z.infer<typeof historyCreateRequestSchema>;
export type HistoryAppendTurnRequest = z.infer<typeof historyAppendTurnRequestSchema>;
export type HistoryAppendVersionRequest = z.infer<typeof historyAppendVersionRequestSchema>;
export type HistorySelectVersionRequest = z.infer<typeof historySelectVersionRequestSchema>;
export type HistoryRenameRequest = z.infer<typeof historyRenameRequestSchema>;
export type HistoryMutationResponse = z.infer<typeof historyMutationResponseSchema>;
