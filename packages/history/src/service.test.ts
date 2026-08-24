import { describe, expect, it } from 'vitest';
import type { ConversationTurn } from '@wild-force/contracts/history';
import { createInMemoryHistoryRepositories } from './repository';
import { createHistoryService } from './service';

const timestamp = '2026-08-11T10:00:00.000Z';
const turn: ConversationTurn = {
  turnId: 'turn-1', question: '力量训练后怎么恢复？',
  answerVersions: [{ answerVersionId: 'answer-1', ordinal: 0, answer: '安排休息日并保证睡眠。', citations: [], outcome: 'answered', createdAt: timestamp }],
  selectedAnswerVersionId: 'answer-1', createdAt: timestamp,
};
const account = { kind: 'account' as const, accountId: 'account-1', sessionId: 'session-1' };

describe('history service', () => {
  it('rejects guests and never creates history', async () => {
    const repositories = createInMemoryHistoryRepositories();
    const service = createHistoryService(repositories);
    await expect(service.create({ actor: { kind: 'guest' }, conversationId: 'conversation-1', title: '训练', createdAt: timestamp })).rejects.toMatchObject({ code: 'unauthorized' });
    expect(await repositories.conversations.findById('conversation-1')).toBeNull();
  });

  it('scopes reads and mutations to the account actor', async () => {
    const repositories = createInMemoryHistoryRepositories();
    const service = createHistoryService(repositories);
    await service.create({ actor: account, conversationId: 'conversation-1', title: '训练', createdAt: timestamp });
    await expect(service.get({ kind: 'account', accountId: 'account-2', sessionId: 'session-2' }, 'conversation-1')).rejects.toMatchObject({ code: 'conversation-not-found' });
    await expect(service.appendTurn({ kind: 'account', accountId: 'account-2', sessionId: 'session-2' }, 'conversation-1', turn, '2026-08-11T10:01:00.000Z')).rejects.toMatchObject({ code: 'conversation-not-found' });
  });

  it('creates, appends and deletes an account conversation', async () => {
    const repositories = createInMemoryHistoryRepositories();
    const service = createHistoryService(repositories);
    await service.create({ actor: account, conversationId: 'conversation-1', title: '训练', createdAt: timestamp });
    const saved = await service.appendTurn(account, 'conversation-1', turn, '2026-08-11T10:01:00.000Z');
    expect(saved.turns).toHaveLength(1);
    await service.remove(account, 'conversation-1', '2026-08-11T10:02:00.000Z');
    expect(await service.list(account)).toEqual([]);
  });

  it('rejects malformed title before storage', async () => {
    const repositories = createInMemoryHistoryRepositories();
    const service = createHistoryService(repositories);
    await expect(service.create({ actor: account, conversationId: 'conversation-1', title: '   ', createdAt: timestamp })).rejects.toMatchObject({ code: 'invalid-input' });
  });

  it('replays an identical create and rejects a conflicting idempotency key', async () => {
    const repositories = createInMemoryHistoryRepositories();
    const service = createHistoryService(repositories);
    const first = await service.createIdempotent({
      actor: account,
      conversationId: 'conversation-1',
      title: '训练',
      createdAt: timestamp,
    });
    const replay = await service.createIdempotent({
      actor: account,
      conversationId: 'conversation-1',
      title: '训练',
      createdAt: '2026-08-11T10:05:00.000Z',
    });

    expect(first.created).toBe(true);
    expect(replay).toEqual({ created: false, record: first.record });
    await expect(
      service.createIdempotent({
        actor: account,
        conversationId: 'conversation-1',
        title: '其他内容',
        createdAt: '2026-08-11T10:06:00.000Z',
      }),
    ).rejects.toMatchObject({ code: 'idempotency-conflict' });
    await expect(
      service.createIdempotent({
        actor: { kind: 'account', accountId: 'account-2', sessionId: 'session-2' },
        conversationId: 'conversation-1',
        title: '训练',
        createdAt: '2026-08-11T10:06:00.000Z',
      }),
    ).rejects.toMatchObject({ code: 'idempotency-conflict' });
  });

  it('replays an identical turn without trusting the retry timestamp', async () => {
    const repositories = createInMemoryHistoryRepositories();
    const service = createHistoryService(repositories);
    await service.create({ actor: account, conversationId: 'conversation-1', title: '训练', createdAt: timestamp });
    const first = await service.appendTurn(account, 'conversation-1', turn, '2026-08-11T10:01:00.000Z');
    const replay = await service.appendTurn(
      account,
      'conversation-1',
      { ...turn, createdAt: '2026-08-11T10:02:00.000Z' },
      '2026-08-11T10:02:00.000Z',
    );

    expect(replay).toEqual(first);
    await expect(
      service.appendTurn(
        account,
        'conversation-1',
        { ...turn, answerVersions: [{ ...turn.answerVersions[0]!, answer: '不同答案' }], createdAt: '2026-08-11T10:03:00.000Z' },
        '2026-08-11T10:03:00.000Z',
      ),
    ).rejects.toMatchObject({ code: 'idempotency-conflict' });
  });

  it('makes delete idempotent without revealing missing or cross-account resources', async () => {
    const repositories = createInMemoryHistoryRepositories();
    const service = createHistoryService(repositories);
    await service.create({ actor: account, conversationId: 'conversation-1', title: '训练', createdAt: timestamp });

    await expect(service.remove(account, 'conversation-1', '2026-08-11T10:01:00.000Z')).resolves.toBeUndefined();
    await expect(service.remove(account, 'conversation-1', '2026-08-11T10:02:00.000Z')).resolves.toBeUndefined();
    await expect(service.remove(account, 'missing', '2026-08-11T10:02:00.000Z')).resolves.toBeUndefined();
    await expect(
      service.remove(
        { kind: 'account', accountId: 'account-2', sessionId: 'session-2' },
        'conversation-1',
        '2026-08-11T10:02:00.000Z',
      ),
    ).resolves.toBeUndefined();
  });
});
