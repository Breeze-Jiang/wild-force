import {
  liveChatEventSchema,
  type LiveChatEvent,
} from '@wild-force/contracts/live-chat';
import type {
  AnswerInput,
  KnowledgeContextProvider,
  ModelClient,
} from './types';
import { buildModelInput, buildRetrievalQuery } from './policy';
import { detectSafetyBoundary } from './safety';

type OrchestratorDependencies = {
  knowledge: KnowledgeContextProvider;
  model: ModelClient;
};

function buildAnswerMetadata(
  dependencies: OrchestratorDependencies,
  knowledgeVersion?: string,
) {
  const modelVersion = dependencies.model.modelVersion;
  const resolvedKnowledgeVersion = knowledgeVersion ?? dependencies.knowledge.snapshotVersion;
  if (
    !modelVersion ||
    !resolvedKnowledgeVersion ||
    !/^\d{4}-\d{2}-\d{2}\.\d+$/.test(resolvedKnowledgeVersion)
  ) return undefined;
  return { modelVersion, knowledgeVersion: resolvedKnowledgeVersion };
}

function errorEvent(
  answerId: string,
  clientRequestId: string,
  code: Extract<LiveChatEvent, { type: 'error' }>['code'],
  message: string,
): LiveChatEvent {
  return liveChatEventSchema.parse({
    type: 'error',
    answerId,
    clientRequestId,
    code,
    message,
  });
}

export class AnswerOrchestrator {
  constructor(private readonly dependencies: OrchestratorDependencies) {}

  async *answer(
    input: AnswerInput,
    signal: AbortSignal,
  ): AsyncIterable<LiveChatEvent> {
    const answerId = `answer-${input.clientRequestId}`;
    const retrievalQuestion = buildRetrievalQuery(input.question, input.history);
    const boundary = detectSafetyBoundary(retrievalQuestion);
    if (boundary) {
      const metadata = buildAnswerMetadata(this.dependencies);
      yield liveChatEventSchema.parse({
        type: 'status',
        answerId,
        clientRequestId: input.clientRequestId,
        kind: 'safety-boundary',
        message: '正在进行安全边界判断。',
      });
      yield liveChatEventSchema.parse({
        type: 'delta',
        answerId,
        clientRequestId: input.clientRequestId,
        sequence: 0,
        text: boundary.message,
        sourceKind: 'safety-boundary',
      });
      yield liveChatEventSchema.parse({
        type: 'done',
        answerId,
        clientRequestId: input.clientRequestId,
        outcome: 'medical-safety-boundary',
        ...(metadata ? { metadata } : {}),
      });
      return;
    }

    yield liveChatEventSchema.parse({
      type: 'status',
      answerId,
      clientRequestId: input.clientRequestId,
      kind: 'retrieving',
      message: '正在检索已审核资料。',
    });

    let context: Awaited<ReturnType<KnowledgeContextProvider['search']>>;
    try {
      context = await this.dependencies.knowledge.search(retrievalQuestion, signal);
    } catch {
      yield errorEvent(
        answerId,
        input.clientRequestId,
        'KNOWLEDGE_UNAVAILABLE',
        '已审核知识库暂时不可用，请稍后重试。',
      );
      return;
    }

    if (context.outcome === 'medical-safety-boundary') {
      const metadata = buildAnswerMetadata(this.dependencies, context.snapshotVersion);
      yield liveChatEventSchema.parse({
        type: 'status', answerId, clientRequestId: input.clientRequestId,
        kind: 'safety-boundary', message: '已审核资料提示需要医疗安全边界。',
      });
      yield liveChatEventSchema.parse({
        type: 'delta', answerId, clientRequestId: input.clientRequestId,
        sequence: 0, text: context.message, sourceKind: 'safety-boundary',
      });
      yield liveChatEventSchema.parse({
        type: 'done', answerId, clientRequestId: input.clientRequestId,
        outcome: 'medical-safety-boundary',
        ...(metadata ? { metadata } : {}),
      });
      return;
    }

    yield liveChatEventSchema.parse({
      type: 'status',
      answerId,
      clientRequestId: input.clientRequestId,
      kind: 'composing',
      message: context.outcome === 'matched' ? '正在依据资料组织回答。' : '资料不足，正在生成标注为补充的回答。',
    });

    const sourceKind = context.outcome === 'matched' ? 'reviewed-knowledge' : 'model-supplement';
    const knownSources = new Map(
      context.outcome === 'matched' ? context.contexts.map((item) => [item.sourceId, item]) : [],
    );
    let sequence = 0;
    try {
      for await (const event of this.dependencies.model.stream(
        buildModelInput(input.question, context, input.history),
        signal,
      )) {
        if (event.type === 'error') {
          yield errorEvent(answerId, input.clientRequestId, event.code, event.message);
          return;
        }
        if (event.type === 'citation') {
          const source = knownSources.get(event.sourceId);
          if (!source) {
            yield errorEvent(
              answerId,
              input.clientRequestId,
              'INVALID_CITATION',
              '回答引用了未在已审核资料中声明的来源。',
            );
            return;
          }
          yield liveChatEventSchema.parse({
            type: 'citation',
            answerId,
            clientRequestId: input.clientRequestId,
            source: {
              sourceId: source.sourceId,
              institution: source.institution,
              title: source.title,
              url: source.url,
              supportedClaim: source.supportedClaim,
            },
          });
          continue;
        }
        if (event.type === 'text' && event.text.trim()) {
          yield liveChatEventSchema.parse({
            type: 'delta',
            answerId,
            clientRequestId: input.clientRequestId,
            sequence,
            text: event.text,
            sourceKind,
          });
          sequence += 1;
        }
      }
    } catch {
      yield errorEvent(
        answerId,
        input.clientRequestId,
        'MODEL_INVALID_RESPONSE',
        '回答服务返回了无法验证的内容，请稍后重试。',
      );
      return;
    }

    if (context.outcome === 'matched') {
      for (const media of context.media) {
        try {
          yield liveChatEventSchema.parse({
            type: 'reference-media',
            answerId,
            clientRequestId: input.clientRequestId,
            media,
          });
        } catch {
          // Optional media must never turn a valid answer into a failed answer.
        }
      }
    }

    const metadata = buildAnswerMetadata(this.dependencies, context.snapshotVersion);
    yield liveChatEventSchema.parse({
      type: 'done',
      answerId,
      clientRequestId: input.clientRequestId,
      outcome: context.outcome === 'matched' ? 'answered' : 'insufficient-evidence',
      ...(metadata ? { metadata } : {}),
    });
  }
}
