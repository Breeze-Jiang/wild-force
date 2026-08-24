import {
  feedbackSubmissionSchema,
  type FeedbackSubmission,
} from '@wild-force/contracts/feedback';
import type { LiveChatCitation } from '@wild-force/contracts/live-chat';

export type PageMemoryFeedbackInput = {
  feedbackId: string;
  answerId: string;
  conversationId?: string;
  question: string;
  answer: string;
  vote: 'up' | 'down';
  reasons: readonly FeedbackSubmission['reasons'][number][];
  note: string;
  citations: readonly LiveChatCitation[];
  modelVersion: string;
  knowledgeVersion: string;
  purposeAcknowledged: boolean;
  submittedAt: string;
};

/**
 * Builds the only page-owned feedback payload shape that a future upload
 * adapter may accept. It validates before returning and never performs I/O.
 */
export function buildPageMemoryFeedbackSubmission(
  input: PageMemoryFeedbackInput,
): FeedbackSubmission {
  return feedbackSubmissionSchema.parse({
    feedbackId: input.feedbackId,
    answerId: input.answerId,
    ...(input.conversationId === undefined
      ? {}
      : { conversationId: input.conversationId }),
    question: input.question,
    answer: input.answer,
    vote: input.vote,
    reasons: [...input.reasons],
    note: input.note,
    sources: input.citations.map(({ sourceId, title, url }) => ({
      sourceId,
      title,
      url,
    })),
    modelVersion: input.modelVersion,
    knowledgeVersion: input.knowledgeVersion,
    purposeAcknowledged: input.purposeAcknowledged,
    submittedAt: input.submittedAt,
  });
}
