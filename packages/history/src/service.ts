import {
  conversationRecordSchema,
  conversationTurnSchema,
  answerVersionWriteSchema,
  type ConversationRecord,
  type ConversationTurn,
  type AnswerVersion,
} from '@wild-force/contracts/history';
import {
  type HistoryRepositories,
  type HistoryRepositoryErrorCode,
} from './repository';

export type HistoryActor =
  | { kind: 'guest' }
  | { kind: 'account'; accountId: string; sessionId: string };

export type CreateConversationInput = {
  actor: HistoryActor;
  conversationId: string;
  title: string;
  createdAt: string;
};

export type HistoryServiceErrorCode =
  | 'unauthorized'
  | 'invalid-input'
  | 'idempotency-conflict'
  | HistoryRepositoryErrorCode;

export class HistoryServiceError extends Error {
  readonly code: HistoryServiceErrorCode;

  constructor(
    code: HistoryServiceErrorCode,
    message: string,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = 'HistoryServiceError';
    this.code = code;
  }
}

function accountActor(actor: HistoryActor): string {
  if (actor.kind !== 'account' || !actor.accountId || !actor.sessionId) {
    throw new HistoryServiceError('unauthorized', '游客不能访问云端历史');
  }
  return actor.accountId;
}

function parseInput<T>(schema: { parse(value: unknown): T }, value: unknown): T {
  try {
    return schema.parse(value);
  } catch (cause) {
    throw new HistoryServiceError('invalid-input', '历史记录内容无法验证', { cause });
  }
}

function hasCode(error: unknown, code: HistoryServiceErrorCode): boolean {
  return error instanceof Error && 'code' in error && (error as { code: unknown }).code === code;
}

function mapRepositoryError(error: unknown): HistoryServiceError {
  if (error instanceof HistoryServiceError) return error;
  if (error instanceof Error && 'code' in error) {
    return new HistoryServiceError(
      (error as { code: HistoryRepositoryErrorCode }).code,
      '历史操作失败',
      { cause: error },
    );
  }
  return new HistoryServiceError('invalid-record', '历史操作失败', { cause: error });
}

async function findById(
  repositories: HistoryRepositories,
  conversationId: string,
): Promise<ConversationRecord | null> {
  try {
    return await repositories.conversations.findById(conversationId);
  } catch (error) {
    throw mapRepositoryError(error);
  }
}

async function ownedRecord(
  repositories: HistoryRepositories,
  accountId: string,
  conversationId: string,
): Promise<ConversationRecord> {
  try {
    const record = await repositories.conversations.findByIdForAccount(
      accountId,
      conversationId,
    );
    if (!record) {
      throw new HistoryServiceError(
        'conversation-not-found',
        '会话不存在或无权访问',
      );
    }
    return record;
  } catch (error) {
    throw mapRepositoryError(error);
  }
}

function replayedCreate(
  existing: ConversationRecord,
  accountId: string,
  title: string,
): { created: false; record: ConversationRecord } {
  if (
    existing.status !== 'active' ||
    existing.accountId !== accountId ||
    existing.title !== title.trim()
  ) {
    throw new HistoryServiceError('idempotency-conflict', '会话幂等标识冲突');
  }
  return { created: false, record: existing };
}

function sameTurnContent(left: ConversationTurn, right: ConversationTurn): boolean {
  return (
    left.turnId === right.turnId &&
    left.question === right.question &&
    left.selectedAnswerVersionId === right.selectedAnswerVersionId &&
    JSON.stringify(left.answerVersions) === JSON.stringify(right.answerVersions)
  );
}

export function createHistoryService(repositories: HistoryRepositories) {
  const service = {
    async create(input: CreateConversationInput): Promise<ConversationRecord> {
      const accountId = accountActor(input.actor);
      const record = parseInput(conversationRecordSchema, {
        conversationId: input.conversationId,
        accountId,
        title: input.title,
        status: 'active',
        createdAt: input.createdAt,
        updatedAt: input.createdAt,
        deletedAt: null,
        turns: [],
      });
      try {
        return await repositories.withTransaction((transaction) =>
          transaction.conversations.create(record),
        );
      } catch (error) {
        throw mapRepositoryError(error);
      }
    },

    async createIdempotent(input: CreateConversationInput): Promise<{
      created: boolean;
      record: ConversationRecord;
    }> {
      const accountId = accountActor(input.actor);
      const existing = await findById(repositories, input.conversationId);
      if (existing) return replayedCreate(existing, accountId, input.title);

      try {
        const record = await service.create(input);
        return { created: true, record };
      } catch (error) {
        if (!hasCode(error, 'conversation-exists')) throw error;
        const raced = await findById(repositories, input.conversationId);
        if (!raced) {
          throw new HistoryServiceError('idempotency-conflict', '会话幂等标识冲突');
        }
        return replayedCreate(raced, accountId, input.title);
      }
    },

    async list(actor: HistoryActor): Promise<readonly ConversationRecord[]> {
      const accountId = accountActor(actor);
      try {
        return await repositories.conversations.listByAccount(accountId);
      } catch (error) {
        throw mapRepositoryError(error);
      }
    },

    async get(actor: HistoryActor, conversationId: string): Promise<ConversationRecord> {
      const accountId = accountActor(actor);
      return ownedRecord(repositories, accountId, conversationId);
    },

    async rename(
      actor: HistoryActor,
      conversationId: string,
      title: string,
      updatedAt: string,
    ): Promise<ConversationRecord> {
      const accountId = accountActor(actor);
      await ownedRecord(repositories, accountId, conversationId);
      try {
        return await repositories.withTransaction((transaction) =>
          transaction.conversations.rename(conversationId, title, updatedAt),
        );
      } catch (error) {
        throw mapRepositoryError(error);
      }
    },

    async appendTurn(
      actor: HistoryActor,
      conversationId: string,
      turn: ConversationTurn,
      updatedAt: string,
    ): Promise<ConversationRecord> {
      const accountId = accountActor(actor);
      const parsedTurn = parseInput(conversationTurnSchema, turn);
      const existing = await ownedRecord(repositories, accountId, conversationId);
      const replay = existing.turns.find((item) => item.turnId === parsedTurn.turnId);
      if (replay) {
        if (sameTurnContent(replay, parsedTurn)) return existing;
        throw new HistoryServiceError('idempotency-conflict', '会话轮次幂等标识冲突');
      }

      try {
        return await repositories.withTransaction((transaction) =>
          transaction.conversations.appendTurn(
            conversationId,
            parsedTurn,
            updatedAt,
          ),
        );
      } catch (error) {
        if (!hasCode(error, 'turn-exists')) throw mapRepositoryError(error);
        const raced = await ownedRecord(repositories, accountId, conversationId);
        const racedTurn = raced.turns.find((item) => item.turnId === parsedTurn.turnId);
        if (racedTurn && sameTurnContent(racedTurn, parsedTurn)) return raced;
        throw new HistoryServiceError('idempotency-conflict', '会话轮次幂等标识冲突');
      }
    },

    async appendVersion(
      actor: HistoryActor,
      conversationId: string,
      turnId: string,
      version: Omit<AnswerVersion, 'ordinal'>,
      updatedAt: string,
    ): Promise<ConversationRecord> {
      const accountId = accountActor(actor);
      const parsedVersion = parseInput(answerVersionWriteSchema, version);
      await ownedRecord(repositories, accountId, conversationId);
      try {
        return await repositories.withTransaction(({ conversations }) =>
          conversations.appendAnswerVersion(conversationId, turnId, parsedVersion, updatedAt),
        );
      } catch (error) {
        throw mapRepositoryError(error);
      }
    },

    async selectVersion(
      actor: HistoryActor,
      conversationId: string,
      turnId: string,
      answerVersionId: string,
      updatedAt: string,
    ): Promise<ConversationRecord> {
      const accountId = accountActor(actor);
      await ownedRecord(repositories, accountId, conversationId);
      try {
        return await repositories.withTransaction(({ conversations }) =>
          conversations.selectAnswerVersion(conversationId, turnId, answerVersionId, updatedAt),
        );
      } catch (error) {
        throw mapRepositoryError(error);
      }
    },

    async reserveVersion(input: {
      actor: HistoryActor;
      conversationId: string;
      turnId: string;
      clientRequestId: string;
      reservedAt: string;
    }) {
      const accountId = accountActor(input.actor);
      await ownedRecord(repositories, accountId, input.conversationId);
      const expiresAt = new Date(Date.parse(input.reservedAt) + 120_000).toISOString();
      try {
        return await repositories.withTransaction(({ answerVersionReservations }) =>
          answerVersionReservations.reserve({
            conversationId: input.conversationId,
            turnId: input.turnId,
            clientRequestId: input.clientRequestId,
            accountId,
            reservedAt: input.reservedAt,
            expiresAt,
          }),
        );
      } catch (error) {
        throw mapRepositoryError(error);
      }
    },

    async releaseVersionReservation(
      actor: HistoryActor,
      conversationId: string,
      turnId: string,
      clientRequestId: string,
    ): Promise<void> {
      const accountId = accountActor(actor);
      try {
        await repositories.withTransaction(({ answerVersionReservations }) =>
          answerVersionReservations.release(conversationId, turnId, clientRequestId, accountId),
        );
      } catch (error) {
        throw mapRepositoryError(error);
      }
    },

    async finalizeVersion(input: {
      actor: HistoryActor;
      conversationId: string;
      turnId: string;
      clientRequestId: string;
      version: Omit<AnswerVersion, 'ordinal'>;
      completedAt: string;
    }): Promise<ConversationRecord> {
      const accountId = accountActor(input.actor);
      const parsedVersion = parseInput(answerVersionWriteSchema, input.version);
      await ownedRecord(repositories, accountId, input.conversationId);
      try {
        return await repositories.withTransaction(({ answerVersionReservations }) =>
          answerVersionReservations.finalize({ ...input, accountId, version: parsedVersion }),
        );
      } catch (error) {
        throw mapRepositoryError(error);
      }
    },

    async remove(
      actor: HistoryActor,
      conversationId: string,
      deletedAt: string,
    ): Promise<void> {
      const accountId = accountActor(actor);
      let existing: ConversationRecord | null;
      try {
        existing = await repositories.conversations.findByIdForAccount(
          accountId,
          conversationId,
        );
      } catch (error) {
        throw mapRepositoryError(error);
      }
      if (!existing) return;

      try {
        await repositories.withTransaction((transaction) =>
          transaction.conversations.markDeleted(conversationId, deletedAt),
        );
      } catch (error) {
        if (
          hasCode(error, 'conversation-deleted') ||
          hasCode(error, 'conversation-not-found')
        ) {
          return;
        }
        throw mapRepositoryError(error);
      }
    },
  };

  return service;
}
