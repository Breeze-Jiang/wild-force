import type {
  ConversationRecord,
  ConversationTurn,
} from '@wild-force/contracts/history';
import type { AuthService } from '@wild-force/auth/service';
import {
  createHistoryService,
  type HistoryActor,
} from '@wild-force/history/service';

type HistoryService = ReturnType<typeof createHistoryService>;

export type FormalSessionSnapshot =
  | { status: 'guest' }
  | {
      status: 'account';
      actor: Extract<HistoryActor, { kind: 'account' }>;
      conversations: readonly ConversationRecord[];
    };

export type FormalSignInInput = {
  accountId: string;
  identifier: string;
  tokenDigest: string;
  sessionId: string;
  now: string;
};

export type FormalSessionRuntimeErrorCode =
  | 'account-mismatch'
  | 'inactive-session'
  | 'unauthenticated';

export class FormalSessionRuntimeError extends Error {
  readonly code: FormalSessionRuntimeErrorCode;

  constructor(code: FormalSessionRuntimeErrorCode, message: string) {
    super(message);
    this.name = 'FormalSessionRuntimeError';
    this.code = code;
  }
}

export type FormalSessionRuntime = {
  getState(): FormalSessionSnapshot;
  signIn(input: FormalSignInInput): Promise<FormalSessionSnapshot>;
  restore(input: { tokenDigest: string; now: string }): Promise<FormalSessionSnapshot>;
  signOut(): FormalSessionSnapshot;
  createConversation(input: {
    conversationId: string;
    title: string;
    createdAt: string;
  }): Promise<ConversationRecord>;
  getConversation(conversationId: string): Promise<ConversationRecord>;
  appendTurn(input: {
    conversationId: string;
    turn: ConversationTurn;
    updatedAt: string;
  }): Promise<ConversationRecord>;
  renameConversation(input: {
    conversationId: string;
    title: string;
    updatedAt: string;
  }): Promise<ConversationRecord>;
  removeConversation(input: {
    conversationId: string;
    deletedAt: string;
  }): Promise<void>;
};

function cloneConversation(record: ConversationRecord): ConversationRecord {
  return {
    ...record,
    turns: record.turns.map((turn) => ({
      ...turn,
      answerVersions: turn.answerVersions.map((version) => ({
        ...version,
        citations: version.citations.map((citation) => ({ ...citation })),
        ...(version.metadata ? { metadata: { ...version.metadata } } : {}),
      })),
    })),
  };
}

function cloneSnapshot(snapshot: FormalSessionSnapshot): FormalSessionSnapshot {
  if (snapshot.status === 'guest') return { status: 'guest' };
  return {
    status: 'account',
    actor: { ...snapshot.actor },
    conversations: snapshot.conversations.map(cloneConversation),
  };
}

function addDays(timestamp: string, days: number): string {
  const value = Date.parse(timestamp);
  if (!Number.isFinite(value)) return timestamp;
  return new Date(value + days * 24 * 60 * 60 * 1000).toISOString();
}

export function createFormalSessionRuntime(dependencies: {
  auth: AuthService;
  history: HistoryService;
}): FormalSessionRuntime {
  let state: FormalSessionSnapshot = { status: 'guest' };

  function requireActor(): Extract<HistoryActor, { kind: 'account' }> {
    if (state.status !== 'account') {
      throw new FormalSessionRuntimeError(
        'unauthenticated',
        '登录状态失效，请重新登录',
      );
    }
    return state.actor;
  }

  async function refresh(actor: Extract<HistoryActor, { kind: 'account' }>) {
    const conversations = await dependencies.history.list(actor);
    state = { status: 'account', actor: { ...actor }, conversations };
    return cloneSnapshot(state);
  }

  async function activate(
    tokenDigest: string,
    now: string,
  ): Promise<FormalSessionSnapshot> {
    const result = await dependencies.auth.resolveSession({ tokenDigest, now });
    if (result.status !== 'active') {
      state = { status: 'guest' };
      throw new FormalSessionRuntimeError(
        'inactive-session',
        '登录状态已失效，请重新登录',
      );
    }
    return refresh({
      kind: 'account',
      accountId: result.session.accountId,
      sessionId: result.session.id,
    });
  }

  return {
    getState() {
      return cloneSnapshot(state);
    },

    async signIn(input) {
      const account = await dependencies.auth.registerAccount({
        accountId: input.accountId,
        identifier: input.identifier,
        now: input.now,
      });
      if (account.account.id !== input.accountId) {
        throw new FormalSessionRuntimeError(
          'account-mismatch',
          '账号标识与登录会话不一致',
        );
      }

      const existing = await dependencies.auth.resolveSession({
        tokenDigest: input.tokenDigest,
        now: input.now,
      });
      if (existing.status === 'active') {
        if (
          existing.session.accountId !== input.accountId ||
          existing.session.id !== input.sessionId
        ) {
          throw new FormalSessionRuntimeError(
            'account-mismatch',
            '账号标识与登录会话不一致',
          );
        }
        return refresh({
          kind: 'account',
          accountId: existing.session.accountId,
          sessionId: existing.session.id,
        });
      }

      await dependencies.auth.createSession({
        id: input.sessionId,
        accountId: input.accountId,
        tokenDigest: input.tokenDigest,
        issuedAt: input.now,
        lastSeenAt: input.now,
        expiresAt: addDays(input.now, 7),
        absoluteExpiresAt: addDays(input.now, 30),
        revokedAt: null,
      });
      return activate(input.tokenDigest, input.now);
    },

    restore(input) {
      return activate(input.tokenDigest, input.now);
    },

    signOut() {
      state = { status: 'guest' };
      return { status: 'guest' };
    },

    async createConversation(input) {
      const actor = requireActor();
      const record = await dependencies.history.create({ actor, ...input });
      await refresh(actor);
      return cloneConversation(record);
    },

    getConversation(conversationId) {
      return dependencies.history.get(requireActor(), conversationId);
    },

    async appendTurn(input) {
      const actor = requireActor();
      const record = await dependencies.history.appendTurn(
        actor,
        input.conversationId,
        input.turn,
        input.updatedAt,
      );
      await refresh(actor);
      return cloneConversation(record);
    },

    async renameConversation(input) {
      const actor = requireActor();
      const record = await dependencies.history.rename(
        actor,
        input.conversationId,
        input.title,
        input.updatedAt,
      );
      await refresh(actor);
      return cloneConversation(record);
    },

    async removeConversation(input) {
      const actor = requireActor();
      await dependencies.history.remove(
        actor,
        input.conversationId,
        input.deletedAt,
      );
      await refresh(actor);
    },
  };
}
