import type { HistoryAppendTurnRequest } from '@wild-force/contracts/history';
import {
  appendAccountHistoryTurn,
  createAccountHistoryConversation,
  type AccountHistoryMutationResult,
} from './account-history-client';

export type AccountHistorySaveIntent = {
  conversationId: string;
  title: string;
  createBeforeAppend: boolean;
  turn: HistoryAppendTurnRequest['turn'];
  signal?: AbortSignal;
};

export function shouldAppendInitialAccountTurn(answerVersionCount: number): boolean {
  return Number.isInteger(answerVersionCount) && answerVersionCount === 1;
}

type AccountHistoryWriteDependencies = {
  create: typeof createAccountHistoryConversation;
  append: typeof appendAccountHistoryTurn;
};

const defaultDependencies: AccountHistoryWriteDependencies = {
  create: createAccountHistoryConversation,
  append: appendAccountHistoryTurn,
};

export async function saveAccountHistoryTurn(
  intent: AccountHistorySaveIntent,
  dependencies: AccountHistoryWriteDependencies = defaultDependencies,
): Promise<AccountHistoryMutationResult> {
  if (intent.createBeforeAppend) {
    const created = await dependencies.create({
      conversationId: intent.conversationId,
      title: intent.title,
      ...(intent.signal ? { signal: intent.signal } : {}),
    });
    if (created.status !== 'success') return created;
  }

  return dependencies.append({
    conversationId: intent.conversationId,
    turn: intent.turn,
    ...(intent.signal ? { signal: intent.signal } : {}),
  });
}

export function mergeAccountHistoryConversation(
  conversations: readonly import('@wild-force/contracts/history').ConversationRecord[],
  conversation: import('@wild-force/contracts/history').ConversationRecord,
) {
  return [
    conversation,
    ...conversations.filter(
      (item) => item.conversationId !== conversation.conversationId,
    ),
  ].toSorted(
    (left, right) => Date.parse(right.updatedAt) - Date.parse(left.updatedAt),
  );
}
