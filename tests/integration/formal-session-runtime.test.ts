import { describe, expect, it } from 'vitest';
import { createInMemoryAuthRepositories } from '@wild-force/auth/repository';
import { createAuthService } from '@wild-force/auth/service';
import { createInMemoryHistoryRepositories } from '@wild-force/history/repository';
import { createHistoryService } from '@wild-force/history/service';
import {
  createFormalSessionRuntime,
  type FormalSessionRuntime,
} from '../../apps/web/src/features/formal-shell/formal-session-runtime';

const NOW = '2026-08-10T09:00:00.000Z';

function createRuntime(): FormalSessionRuntime {
  const auth = createAuthService(
    createInMemoryAuthRepositories({
      allowlistedIdentifiers: ['demo@wildforce.local', 'second@wildforce.local'],
    }),
  );
  const history = createHistoryService(createInMemoryHistoryRepositories());
  return createFormalSessionRuntime({ auth, history });
}

describe('formal session runtime boundary', () => {
  it('loads account history and clears it on logout', async () => {
    const runtime = createRuntime();
    const signedIn = await runtime.signIn({
      accountId: 'account-demo',
      identifier: 'demo@wildforce.local',
      tokenDigest: 'token-demo',
      sessionId: 'session-demo',
      now: NOW,
    });

    expect(signedIn.status).toBe('account');
    expect(signedIn.actor).toEqual({
      kind: 'account',
      accountId: 'account-demo',
      sessionId: 'session-demo',
    });
    expect(signedIn.conversations).toHaveLength(0);
    expect(runtime.signOut()).toEqual({ status: 'guest' });
    expect(runtime.getState()).toEqual({ status: 'guest' });
  });

  it('fails closed when the active account asks for another account conversation', async () => {
    const runtime = createRuntime();
    await runtime.signIn({
      accountId: 'account-one',
      identifier: 'demo@wildforce.local',
      tokenDigest: 'token-one',
      sessionId: 'session-one',
      now: NOW,
    });
    const first = await runtime.createConversation({
      conversationId: 'conversation-one',
      title: '第一条会话',
      createdAt: NOW,
    });
    expect(first.accountId).toBe('account-one');

    await runtime.signOut();
    await runtime.signIn({
      accountId: 'account-two',
      identifier: 'second@wildforce.local',
      tokenDigest: 'token-two',
      sessionId: 'session-two',
      now: NOW,
    });
    await expect(runtime.getConversation('conversation-one')).rejects.toMatchObject({
      code: 'conversation-not-found',
    });
    expect(runtime.getState().status).toBe('account');
    expect(runtime.getState().status === 'account' ? runtime.getState().conversations : []).toHaveLength(0);
  });

  it('appends a completed answer and refreshes the account snapshot', async () => {
    const runtime = createRuntime();
    await runtime.signIn({
      accountId: 'account-demo',
      identifier: 'demo@wildforce.local',
      tokenDigest: 'token-demo',
      sessionId: 'session-demo',
      now: NOW,
    });
    await runtime.createConversation({
      conversationId: 'conversation-demo',
      title: '新手训练频率',
      createdAt: NOW,
    });

    await runtime.appendTurn({
      conversationId: 'conversation-demo',
      updatedAt: '2026-08-10T09:00:01.000Z',
      turn: {
        turnId: 'answer-demo',
        question: '新手一周练几次？',
        answerVersions: [{
          answerVersionId: 'answer-demo-version-1',
          ordinal: 0,
          answer: '可以从每周两次开始。',
          citations: [],
          outcome: 'answered',
          createdAt: '2026-08-10T09:00:01.000Z',
        }],
        selectedAnswerVersionId: 'answer-demo-version-1',
        createdAt: '2026-08-10T09:00:01.000Z',
      },
    });

    const state = runtime.getState();
    expect(state.status).toBe('account');
    expect(state.status === 'account' ? state.conversations[0]?.turns : []).toHaveLength(1);
  });
});
