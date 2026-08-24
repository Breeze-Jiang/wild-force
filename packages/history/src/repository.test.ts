import { describe, expect, it } from 'vitest';
import type { ConversationRecord, ConversationTurn } from '@wild-force/contracts/history';
import { createInMemoryHistoryRepositories } from './repository';

const createdAt = '2026-08-11T10:00:00.000Z';
const turn: ConversationTurn = {
  turnId: 'turn-1', question: '新手一周练几次？',
  answerVersions: [{ answerVersionId: 'answer-1', ordinal: 0, answer: '可以从每周 2–3 次开始。', citations: [], outcome: 'answered', createdAt }],
  selectedAnswerVersionId: 'answer-1', createdAt,
};
function record(conversationId = 'conversation-1', accountId = 'account-1'): ConversationRecord {
  return { conversationId, accountId, title: '训练频率', status: 'active', createdAt, updatedAt: createdAt, deletedAt: null, turns: [] };
}

describe('in-memory history repositories', () => {
  it('commits create, rename and append operations', async () => {
    const repositories = createInMemoryHistoryRepositories();
    await repositories.withTransaction(async (transaction) => {
      await transaction.conversations.create(record());
      await transaction.conversations.rename('conversation-1', '训练频率与恢复', '2026-08-11T10:01:00.000Z');
      await transaction.conversations.appendTurn('conversation-1', turn, '2026-08-11T10:02:00.000Z');
    });
    const saved = await repositories.conversations.findById('conversation-1');
    expect(saved).toMatchObject({ title: '训练频率与恢复', turns: [turn] });
  });

  it('hides deleted conversations from account reads and lists', async () => {
    const repositories = createInMemoryHistoryRepositories();
    await repositories.withTransaction(async (transaction) => { await transaction.conversations.create(record()); });
    await repositories.withTransaction(async (transaction) => { await transaction.conversations.markDeleted('conversation-1', '2026-08-11T10:03:00.000Z'); });
    expect(await repositories.conversations.findByIdForAccount('account-1', 'conversation-1')).toBeNull();
    expect(await repositories.conversations.listByAccount('account-1')).toEqual([]);
    expect(await repositories.conversations.findById('conversation-1')).toMatchObject({ status: 'deleted' });
  });

  it('rolls back an append when a later mutation fails', async () => {
    const repositories = createInMemoryHistoryRepositories({ failAfterMutation: 'append-turn' });
    await repositories.withTransaction(async (transaction) => { await transaction.conversations.create(record()); });
    await expect(repositories.withTransaction(async (transaction) => {
      await transaction.conversations.appendTurn('conversation-1', turn, '2026-08-11T10:02:00.000Z');
    })).rejects.toMatchObject({ code: 'invalid-record' });
    expect((await repositories.conversations.findById('conversation-1'))?.turns).toEqual([]);
  });

  it('rejects duplicate conversation and turn identifiers', async () => {
    const repositories = createInMemoryHistoryRepositories();
    await repositories.withTransaction(async (transaction) => {
      await transaction.conversations.create(record());
      await transaction.conversations.appendTurn('conversation-1', turn, '2026-08-11T10:02:00.000Z');
    });
    await expect(repositories.withTransaction((transaction) => transaction.conversations.create(record()))).rejects.toMatchObject({ code: 'conversation-exists' });
    await expect(repositories.withTransaction((transaction) => transaction.conversations.appendTurn('conversation-1', turn, '2026-08-11T10:03:00.000Z'))).rejects.toMatchObject({ code: 'turn-exists' });
  });

  it('detects an outside write during a transaction', async () => {
    const repositories = createInMemoryHistoryRepositories();
    let release!: () => void;
    const pause = new Promise<void>((resolve) => { release = resolve; });
    const transaction = repositories.withTransaction(async (view) => { await view.conversations.create(record()); await pause; });
    await Promise.resolve();
    await repositories.conversations.create(record('conversation-outside', 'account-2'));
    release();
    await expect(transaction).rejects.toMatchObject({ code: 'transaction-conflict' });
    expect(await repositories.conversations.findById('conversation-1')).toBeNull();
    expect(await repositories.conversations.findById('conversation-outside')).not.toBeNull();
  });
});
