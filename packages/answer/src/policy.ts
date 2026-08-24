import type { LiveChatSourceKind } from '@wild-force/contracts/live-chat';
import type { LiveChatHistoryTurn } from '@wild-force/contracts/live-chat';
import type { KnowledgeContextResult, ModelInput } from './types';

export function sourceKindForKnowledge(result: KnowledgeContextResult): LiveChatSourceKind {
  return result.outcome === 'matched' ? 'reviewed-knowledge' : result.outcome === 'medical-safety-boundary' ? 'safety-boundary' : 'model-supplement';
}

export function buildModelInput(
  question: string,
  result: KnowledgeContextResult,
  history: LiveChatHistoryTurn[],
): ModelInput {
  return {
    question,
    contexts: result.outcome === 'matched' ? result.contexts : [],
    history,
    sourceKind: sourceKindForKnowledge(result) === 'reviewed-knowledge'
      ? 'reviewed-knowledge'
      : 'model-supplement',
  };
}

export function buildRetrievalQuery(
  question: string,
  history: LiveChatHistoryTurn[],
): string {
  const currentQuestion = question.trim();
  const previousQuestion = history.at(-1)?.question;
  if (!previousQuestion) return currentQuestion;
  const prefix = `上一问：${previousQuestion}\n当前追问：`;
  return `${prefix.slice(0, Math.max(0, 2000 - currentQuestion.length))}${currentQuestion}`;
}
