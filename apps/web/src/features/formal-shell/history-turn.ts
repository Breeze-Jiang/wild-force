import {
  conversationTurnSchema,
  type AnswerVersion,
  type ConversationTurn,
} from '@wild-force/contracts/history';
import type {
  LiveAnswerMetadata,
  LiveChatCitation,
} from '@wild-force/contracts/live-chat';

export type PageMemoryHistoryTurnInput = {
  turnId: string;
  question: string;
  answer: string;
  citations: readonly LiveChatCitation[];
  outcome: AnswerVersion['outcome'];
  metadata?: LiveAnswerMetadata;
  createdAt: string;
};

/**
 * Creates the only formal-page turn shape a future authenticated history
 * adapter may accept. It validates provenance and performs no I/O.
 */
export function buildPageMemoryHistoryTurn(
  input: PageMemoryHistoryTurnInput,
): ConversationTurn {
  return conversationTurnSchema.parse({
    turnId: input.turnId,
    question: input.question,
    answerVersions: [{
      answerVersionId: input.turnId,
      ordinal: 0,
      answer: input.answer,
      citations: input.citations.map((citation) => ({ ...citation })),
      outcome: input.outcome,
      ...(input.metadata ? { metadata: input.metadata } : {}),
      createdAt: input.createdAt,
    }],
    selectedAnswerVersionId: input.turnId,
    createdAt: input.createdAt,
  });
}
