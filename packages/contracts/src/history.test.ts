import { describe, expect, it } from 'vitest';
import {
  answerVersionSchema,
  conversationRecordSchema,
  historyAppendVersionRequestSchema,
  historyAppendTurnRequestSchema,
  historyApiErrorSchema,
  historyCreateRequestSchema,
  historyListResponseSchema,
  historyMutationResponseSchema,
  historyRenameRequestSchema,
  historySelectVersionRequestSchema,
} from './history';

const baseRecord = {
  conversationId: 'conversation-1',
  accountId: 'account-1',
  title: '训练频率',
  status: 'active' as const,
  createdAt: '2026-08-11T10:00:00.000Z',
  updatedAt: '2026-08-11T10:01:00.000Z',
  deletedAt: null,
  turns: [{
    turnId: 'turn-1',
    question: '新手一周练几次？',
    answerVersions: [{
      answerVersionId: 'answer-1',
      ordinal: 0,
      answer: '可以从每周 2–3 次开始。',
      citations: [],
      outcome: 'answered' as const,
      metadata: { modelVersion: 'fake-model-1', knowledgeVersion: '2026-08-07.1' },
      createdAt: '2026-08-11T10:00:30.000Z',
    }],
    selectedAnswerVersionId: 'answer-1',
    createdAt: '2026-08-11T10:00:30.000Z',
  }],
};

describe('conversationRecordSchema', () => {
  it('accepts a bounded account conversation with answer provenance', () => {
    expect(conversationRecordSchema.parse(baseRecord)).toEqual(baseRecord);
  });

  it('rejects unknown fields and duplicate turn ids', () => {
    expect(() => conversationRecordSchema.parse({ ...baseRecord, secret: true })).toThrow();
    expect(() => conversationRecordSchema.parse({ ...baseRecord, turns: [baseRecord.turns[0], baseRecord.turns[0]] })).toThrow();
  });

  it('rejects invalid answer version collections and dangling selections', () => {
    const turn = baseRecord.turns[0]!;
    const version = turn.answerVersions[0]!;
    expect(() => conversationRecordSchema.parse({
      ...baseRecord,
      turns: [{ ...turn, answerVersions: [] }],
    })).toThrow();
    expect(() => conversationRecordSchema.parse({
      ...baseRecord,
      turns: [{ ...turn, answerVersions: Array.from({ length: 11 }, (_, ordinal) => ({
        ...version,
        answerVersionId: `answer-${ordinal}`,
        ordinal,
      })) }],
    })).toThrow();
    expect(() => conversationRecordSchema.parse({
      ...baseRecord,
      turns: [{ ...turn, answerVersions: [version, { ...version }] }],
    })).toThrow();
    expect(() => conversationRecordSchema.parse({
      ...baseRecord,
      turns: [{ ...turn, answerVersions: [version, { ...version, answerVersionId: 'answer-2' }] }],
    })).toThrow();
    expect(() => conversationRecordSchema.parse({
      ...baseRecord,
      turns: [{ ...turn, selectedAnswerVersionId: 'answer-missing' }],
    })).toThrow();
  });

  it('keeps the 100-turn limit independent from answer version count', () => {
    const turns = Array.from({ length: 100 }, (_, index) => ({
      ...baseRecord.turns[0]!,
      turnId: `turn-${index}`,
      answerVersions: Array.from({ length: 10 }, (_, ordinal) => ({
        ...baseRecord.turns[0]!.answerVersions[0]!,
        answerVersionId: `answer-${index}-${ordinal}`,
        ordinal,
      })),
      selectedAnswerVersionId: `answer-${index}-9`,
    }));
    expect(conversationRecordSchema.parse({ ...baseRecord, turns }).turns).toHaveLength(100);
  });

  it('rejects inconsistent deletion and backwards lifecycle timestamps', () => {
    expect(() => conversationRecordSchema.parse({ ...baseRecord, status: 'deleted', deletedAt: null })).toThrow();
    expect(() => conversationRecordSchema.parse({ ...baseRecord, updatedAt: '2026-08-11T09:59:00.000Z' })).toThrow();
    expect(() => conversationRecordSchema.parse({ ...baseRecord, status: 'deleted', deletedAt: '2026-08-11T10:02:00.000Z' })).toThrow();
  });
});

describe('history HTTP schemas', () => {
  it('accepts a bounded strict conversation list', () => {
    expect(historyListResponseSchema.parse({ conversations: [baseRecord] })).toEqual({
      conversations: [baseRecord],
    });
    expect(() =>
      historyListResponseSchema.parse({ conversations: [baseRecord], sessionToken: 'secret' }),
    ).toThrow();
    expect(() =>
      historyListResponseSchema.parse({
        conversations: [{ ...baseRecord, accountId: '../other-account' }],
      }),
    ).toThrow();
  });

  it('accepts only the safe public history errors', () => {
    expect(
      historyApiErrorSchema.parse({ error: 'AUTH_REQUIRED', message: '请先登录。' }),
    ).toEqual({ error: 'AUTH_REQUIRED', message: '请先登录。' });
    expect(
      historyApiErrorSchema.parse({
        error: 'HISTORY_UNAVAILABLE',
        message: '历史服务暂不可用。',
      }),
    ).toEqual({ error: 'HISTORY_UNAVAILABLE', message: '历史服务暂不可用。' });
    for (const error of [
      'HISTORY_INVALID_REQUEST',
      'HISTORY_NOT_FOUND',
      'HISTORY_CONFLICT',
    ] as const) {
      expect(historyApiErrorSchema.parse({ error, message: '安全提示。' })).toEqual({
        error,
        message: '安全提示。',
      });
    }
    expect(() =>
      historyApiErrorSchema.parse({ error: 'SQL_ERROR', message: 'select failed' }),
    ).toThrow();
    expect(() =>
      historyApiErrorSchema.parse({
        error: 'AUTH_REQUIRED',
        message: '请先登录。',
        detail: 'cookie=secret',
      }),
    ).toThrow();
  });

  it('accepts strict timestamp-free write requests and mutation responses', () => {
    expect(
      historyCreateRequestSchema.parse({
        conversationId: 'conversation-1',
        title: ' 训练频率 ',
      }),
    ).toEqual({ conversationId: 'conversation-1', title: '训练频率' });
    expect(historyRenameRequestSchema.parse({ title: '新标题' })).toEqual({ title: '新标题' });
    expect(
      historyAppendTurnRequestSchema.parse({
        turn: {
          turnId: 'turn-2',
          question: '一周练几次？',
          answerVersion: {
            answerVersionId: 'answer-2',
            answer: '从每周两到三次开始。',
            citations: [],
            outcome: 'answered',
          },
        },
      }),
    ).toEqual({
      turn: {
        turnId: 'turn-2',
        question: '一周练几次？',
        answerVersion: {
          answerVersionId: 'answer-2',
          answer: '从每周两到三次开始。',
          citations: [],
          outcome: 'answered',
        },
      },
    });
    expect(historyAppendVersionRequestSchema.parse({
      answerVersion: {
        answerVersionId: 'answer-3',
        answer: '也可以按恢复情况调整。',
        citations: [],
        outcome: 'answered',
      },
    })).toEqual({
      answerVersion: {
        answerVersionId: 'answer-3',
        answer: '也可以按恢复情况调整。',
        citations: [],
        outcome: 'answered',
      },
    });
    expect(historySelectVersionRequestSchema.parse({ answerVersionId: 'answer-1' })).toEqual({
      answerVersionId: 'answer-1',
    });
    expect(answerVersionSchema.parse(baseRecord.turns[0]!.answerVersions[0]!)).toEqual(
      baseRecord.turns[0]!.answerVersions[0],
    );
    expect(historyMutationResponseSchema.parse({ conversation: baseRecord })).toEqual({
      conversation: baseRecord,
    });
  });

  it('rejects write timestamps, account identity and unknown fields', () => {
    expect(() =>
      historyCreateRequestSchema.parse({
        conversationId: 'conversation-1',
        title: '训练频率',
        accountId: 'account-2',
      }),
    ).toThrow();
    expect(() => historyRenameRequestSchema.parse({ title: '新标题', updatedAt: baseRecord.updatedAt })).toThrow();
    expect(() =>
      historyAppendTurnRequestSchema.parse({
        turn: {
          turnId: 'turn-2',
          question: '一周练几次？',
          answerVersion: {
            answerVersionId: 'answer-2', answer: '从每周两次开始。', citations: [],
            outcome: 'answered', createdAt: baseRecord.createdAt,
          },
        },
      }),
    ).toThrow();
    expect(() => historyAppendVersionRequestSchema.parse({
      answerVersion: {
        answerVersionId: 'answer-2', answer: '从每周两次开始。', citations: [],
        outcome: 'answered', ordinal: 1,
      },
    })).toThrow();
    expect(() => historySelectVersionRequestSchema.parse({
      answerVersionId: 'answer-1', accountId: 'account-2',
    })).toThrow();
  });
});
