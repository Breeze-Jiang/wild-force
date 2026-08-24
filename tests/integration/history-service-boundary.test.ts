import { describe, expect, it } from 'vitest';
import { createInMemoryHistoryRepositories } from '@wild-force/history/repository';
import { createHistoryService } from '@wild-force/history/service';
import { buildPageMemoryHistoryTurn } from '../../apps/web/src/features/formal-shell/history-turn';

const createdAt = '2026-08-11T10:00:00.000Z';

function pageTurn() {
  return buildPageMemoryHistoryTurn({
    turnId: 'answer-1',
    question: '新手一周练几次力量训练？',
    answer: '健康成年新手通常可以从每周 2–3 次开始。',
    citations: [{
      sourceId: 'source-acsm',
      institution: 'ACSM',
      title: 'Progression Models in Resistance Training',
      url: 'https://example.com/acsm',
      supportedClaim: '健康成年新手可以规律、渐进地训练。',
    }],
    outcome: 'answered',
    metadata: { modelVersion: 'fake-model-1', knowledgeVersion: '2026-08-07.1' },
    createdAt,
  });
}

describe('page answer to provider-neutral history boundary', () => {
  it('persists a validated completed turn only for an account actor', async () => {
    const repositories = createInMemoryHistoryRepositories();
    const service = createHistoryService(repositories);
    const actor = { kind: 'account' as const, accountId: 'account-1', sessionId: 'session-1' };
    await service.create({ actor, conversationId: 'conversation-1', title: '训练频率', createdAt });
    const saved = await service.appendTurn(actor, 'conversation-1', pageTurn(), '2026-08-11T10:01:00.000Z');
    expect(saved.turns).toEqual([pageTurn()]);
  });

  it('rejects the same page turn for a guest actor', async () => {
    const repositories = createInMemoryHistoryRepositories();
    const service = createHistoryService(repositories);
    await expect(service.appendTurn({ kind: 'guest' }, 'conversation-1', pageTurn(), '2026-08-11T10:01:00.000Z')).rejects.toMatchObject({ code: 'unauthorized' });
    expect(await repositories.conversations.findById('conversation-1')).toBeNull();
  });

  it('reserves, finalizes, selects and idempotently replays answer versions', async () => {
    const repositories = createInMemoryHistoryRepositories();
    const service = createHistoryService(repositories);
    const actor = { kind: 'account' as const, accountId: 'account-1', sessionId: 'session-1' };
    await service.create({ actor, conversationId: 'conversation-1', title: '训练频率', createdAt });
    await service.appendTurn(actor, 'conversation-1', pageTurn(), '2026-08-11T10:01:00.000Z');
    const reserved = await service.reserveVersion({
      actor, conversationId: 'conversation-1', turnId: 'answer-1',
      clientRequestId: 'request-2', reservedAt: '2026-08-11T10:01:01.000Z',
    });
    expect(reserved.replayed).toBe(false);
    expect(reserved.reservation.expiresAt).toBe('2026-08-11T10:03:01.000Z');
    await expect(service.reserveVersion({
      actor, conversationId: 'conversation-1', turnId: 'answer-1',
      clientRequestId: 'request-2', reservedAt: '2026-08-11T10:01:02.000Z',
    })).resolves.toMatchObject({ replayed: true });
    const version = {
      answerVersionId: 'answer-2', answer: '也可以根据恢复情况调整。', citations: [],
      outcome: 'answered' as const, createdAt: '2026-08-11T10:01:30.000Z',
    };
    const finalized = await service.finalizeVersion({
      actor, conversationId: 'conversation-1', turnId: 'answer-1',
      clientRequestId: 'request-2', version, completedAt: version.createdAt,
    });
    expect(finalized.turns[0]).toMatchObject({
      selectedAnswerVersionId: 'answer-2',
      answerVersions: [{ ordinal: 0 }, { answerVersionId: 'answer-2', ordinal: 1 }],
    });
    await expect(service.appendVersion(
      actor, 'conversation-1', 'answer-1', version, version.createdAt,
    )).resolves.toEqual(finalized);
    const selected = await service.selectVersion(
      actor, 'conversation-1', 'answer-1', 'answer-1', '2026-08-11T10:02:00.000Z',
    );
    expect(selected.turns[0]?.selectedAnswerVersionId).toBe('answer-1');
  });

  it('enforces active reservations plus persisted versions and releases a slot', async () => {
    const repositories = createInMemoryHistoryRepositories();
    const service = createHistoryService(repositories);
    const actor = { kind: 'account' as const, accountId: 'account-1', sessionId: 'session-1' };
    await service.create({ actor, conversationId: 'conversation-1', title: '训练频率', createdAt });
    await service.appendTurn(actor, 'conversation-1', pageTurn(), '2026-08-11T10:01:00.000Z');
    for (let index = 1; index <= 9; index += 1) {
      await service.reserveVersion({
        actor, conversationId: 'conversation-1', turnId: 'answer-1',
        clientRequestId: `request-${index}`, reservedAt: '2026-08-11T10:01:01.000Z',
      });
    }
    await expect(service.reserveVersion({
      actor, conversationId: 'conversation-1', turnId: 'answer-1',
      clientRequestId: 'request-limit', reservedAt: '2026-08-11T10:01:02.000Z',
    })).rejects.toMatchObject({ code: 'version-limit' });
    await service.releaseVersionReservation(actor, 'conversation-1', 'answer-1', 'request-9');
    await expect(service.reserveVersion({
      actor, conversationId: 'conversation-1', turnId: 'answer-1',
      clientRequestId: 'request-after-release', reservedAt: '2026-08-11T10:01:03.000Z',
    })).resolves.toMatchObject({ replayed: false });
  });
});
