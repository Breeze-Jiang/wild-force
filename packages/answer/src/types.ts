import type {
  LiveChatEvent,
  LiveChatRequest,
  LiveChatCitation,
  LiveChatReferenceMedia,
  LiveChatHistoryTurn,
} from '@wild-force/contracts/live-chat';

export type KnowledgeContext = LiveChatCitation & {
  excerpt: string;
};

export type ReferenceMedia = LiveChatReferenceMedia;

export type KnowledgeContextResult =
  | {
      outcome: 'matched';
      snapshotVersion: string;
      contexts: KnowledgeContext[];
      media: ReferenceMedia[];
    }
  | {
      outcome: 'insufficient-evidence';
      snapshotVersion: string;
      message: string;
    }
  | {
      outcome: 'medical-safety-boundary';
      snapshotVersion: string;
      message: string;
    };

export interface KnowledgeContextProvider {
  readonly snapshotVersion?: string;
  search(
    question: string,
    signal: AbortSignal,
  ): Promise<KnowledgeContextResult>;
}

export type ModelEvent =
  | { type: 'text'; text: string }
  | { type: 'citation'; sourceId: string }
  | { type: 'error'; code: 'MODEL_UNAVAILABLE' | 'MODEL_TIMEOUT' | 'MODEL_INVALID_RESPONSE'; message: string };

export type ModelInput = {
  question: string;
  contexts: KnowledgeContext[];
  sourceKind: 'reviewed-knowledge' | 'model-supplement';
  history: LiveChatHistoryTurn[];
};

export interface ModelClient {
  readonly modelVersion?: string;
  stream(input: ModelInput, signal: AbortSignal): AsyncIterable<ModelEvent>;
}

export type AnswerInput = Pick<LiveChatRequest, 'question' | 'clientRequestId' | 'conversationId'> & {
  history: LiveChatHistoryTurn[];
};
export type AnswerEvent = LiveChatEvent;
