import { describe, expect, it, vi } from 'vitest';
import type { ConversationRecord } from '@wild-force/contracts/history';
import {
  mergeAccountHistoryConversation,
  saveAccountHistoryTurn,
  shouldAppendInitialAccountTurn,
} from './account-history-write';

const conversation: ConversationRecord = {
  conversationId: 'conversation-1',
  accountId: 'account-1',
  title: '训练频率',
  status: 'active',
  createdAt: '2026-08-12T10:00:00.000Z',
  updatedAt: '2026-08-12T10:00:00.000Z',
  deletedAt: null,
  turns: [],
};

const intent = {
  conversationId: 'conversation-1',
  title: '训练频率',
  createBeforeAppend: true,
  turn: {
    turnId: 'answer-1',
    question: '新手一周练几次？',
    answerVersion: {
      answerVersionId: 'answer-1', answer: '每周两到三次。', citations: [], outcome: 'answered' as const,
    },
  },
};

describe('account history write orchestration', () => {
  it('only routes the initial answer through the turn endpoint', () => {
    expect(shouldAppendInitialAccountTurn(1)).toBe(true);
    expect(shouldAppendInitialAccountTurn(2)).toBe(false);
    expect(shouldAppendInitialAccountTurn(10)).toBe(false);
    expect(shouldAppendInitialAccountTurn(0)).toBe(false);
  });

  it('creates only for a first turn and appends after create succeeds', async () => {
    const create = vi.fn(async () => ({ status: 'success' as const, conversation }));
    const append = vi.fn(async () => ({ status: 'success' as const, conversation }));

    await expect(saveAccountHistoryTurn(intent, { create, append })).resolves.toEqual({
      status: 'success',
      conversation,
    });
    expect(create).toHaveBeenCalledOnce();
    expect(append).toHaveBeenCalledOnce();
    expect(create.mock.invocationCallOrder[0]!).toBeLessThan(
      append.mock.invocationCallOrder[0]!,
    );

    create.mockClear();
    append.mockClear();
    await saveAccountHistoryTurn(
      { ...intent, createBeforeAppend: false },
      { create, append },
    );
    expect(create).not.toHaveBeenCalled();
    expect(append).toHaveBeenCalledOnce();
  });

  it('does not append after create failure and preserves auth-required', async () => {
    const append = vi.fn(async () => ({ status: 'success' as const, conversation }));
    await expect(
      saveAccountHistoryTurn(intent, {
        create: async () => ({ status: 'auth-required' }),
        append,
      }),
    ).resolves.toEqual({ status: 'auth-required' });
    expect(append).not.toHaveBeenCalled();
  });

  it('replaces and sorts the server-owned conversation snapshot', () => {
    const older = {
      ...conversation,
      conversationId: 'conversation-older',
      updatedAt: '2026-08-12T09:00:00.000Z',
    };
    const updated = {
      ...conversation,
      turns: [{
        turnId: intent.turn.turnId,
        question: intent.turn.question,
        answerVersions: [{ ...intent.turn.answerVersion, ordinal: 0, createdAt: '2026-08-12T10:01:00.000Z' }],
        selectedAnswerVersionId: intent.turn.answerVersion.answerVersionId,
        createdAt: '2026-08-12T10:01:00.000Z',
      }],
      updatedAt: '2026-08-12T10:01:00.000Z',
    };

    expect(
      mergeAccountHistoryConversation([older, conversation], updated).map(
        (item) => item.conversationId,
      ),
    ).toEqual(['conversation-1', 'conversation-older']);
  });
});
