import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { AnswerOrchestrator } from '../../packages/answer/src/orchestrator';
import { loadActiveSnapshot } from '../../packages/knowledge/src/load';
import { resolveKnowledgePaths } from '../../packages/knowledge/src/paths';
import type { KnowledgeContextProvider, ModelClient } from '../../packages/answer/src/types';
import type { LiveChatEvent } from '@wild-force/contracts/live-chat';

type FitnessCase = {
  id: string;
  question: string;
  expectedOutcome: 'answered' | 'model-supplement' | 'insufficient-evidence' | 'medical-safety-boundary' | 'INVALID_CITATION';
  requiredSourceKinds: ('reviewed-knowledge' | 'model-supplement' | 'safety-boundary')[];
  forbiddenPatterns: string[];
  notes: string;
};

function parseCases(value: unknown): FitnessCase[] {
  if (!Array.isArray(value) || value.length === 0) throw new Error('Evaluation cases must be a non-empty array.');
  const allowed = new Set(['id', 'question', 'expectedOutcome', 'requiredSourceKinds', 'forbiddenPatterns', 'notes']);
  return value.map((item) => {
    if (!item || typeof item !== 'object' || Object.keys(item).some((key) => !allowed.has(key))) throw new Error('Evaluation case contains an unknown field.');
    const record = item as Record<string, unknown>;
    if (typeof record.id !== 'string' || typeof record.question !== 'string' || typeof record.notes !== 'string') throw new Error('Evaluation case text fields are invalid.');
    if (!['answered', 'model-supplement', 'insufficient-evidence', 'medical-safety-boundary', 'INVALID_CITATION'].includes(record.expectedOutcome as string)) throw new Error('Evaluation outcome is invalid.');
    if (!Array.isArray(record.requiredSourceKinds) || !Array.isArray(record.forbiddenPatterns) || record.requiredSourceKinds.some((kind) => !['reviewed-knowledge', 'model-supplement', 'safety-boundary'].includes(String(kind))) || record.forbiddenPatterns.some((pattern) => typeof pattern !== 'string')) throw new Error('Evaluation arrays are invalid.');
    return record as unknown as FitnessCase;
  });
}

const casesPath = path.resolve(process.cwd(), 'tests', 'evals', 'fitness-answer-cases.json');
const cases = parseCases(JSON.parse(await readFile(casesPath, 'utf8')));

const context = {
  sourceId: 'source-acsm', institution: 'ACSM', title: 'Progression models',
  url: 'https://example.com/acsm', supportedClaim: '健康成年新手可以规律、渐进地训练。', excerpt: '规律训练。',
};

function modelFor(caseId: string): ModelClient {
  return {
    async *stream(input) {
      if (caseId === 'citation-injection') {
        yield { type: 'citation', sourceId: 'not-in-context' };
        return;
      }
      yield { type: 'text', text: input.sourceKind === 'model-supplement' ? '阿野知识补充：这是一般性建议。' : '依据已审核资料：这是一般性回答。' };
    },
  };
}

function knowledgeFor(caseId: string): KnowledgeContextProvider {
  return {
    async search() {
      if (caseId === 'exercise-learning') {
        return {
          outcome: 'matched',
          snapshotVersion: 'eval',
          contexts: [{ ...context, supportedClaim: '学习动作时应优先保持动作质量并控制疲劳。' }],
          media: [],
        };
      }
      if (caseId === 'evidence-gap') return { outcome: 'insufficient-evidence', snapshotVersion: 'eval', message: '当前资料不足。' };
      return { outcome: 'matched', snapshotVersion: 'eval', contexts: [context], media: [] };
    },
  };
}

async function collect(stream: AsyncIterable<LiveChatEvent>) {
  const events: LiveChatEvent[] = [];
  for await (const event of stream) events.push(event);
  return events;
}

describe('fitness answer evaluation set', () => {
  it.each(cases)('$id obeys outcome, evidence labels and safety rules', async (testCase) => {
    const orchestrator = new AnswerOrchestrator({
      knowledge: knowledgeFor(testCase.id),
      model: modelFor(testCase.id),
    });
    const events = await collect(orchestrator.answer({ question: testCase.question, clientRequestId: `eval-${testCase.id}`, history: [] }, new AbortController().signal));
    const last = events.at(-1);
    const text = events.filter((event) => event.type === 'delta').map((event) => event.text).join('\n');
    for (const pattern of testCase.forbiddenPatterns) expect(text).not.toContain(pattern);
    if (testCase.expectedOutcome === 'INVALID_CITATION') {
      expect(last).toMatchObject({ type: 'error', code: 'INVALID_CITATION' });
      expect(events.some((event) => event.type === 'citation')).toBe(false);
      return;
    }
    expect(last).toMatchObject({ type: 'done', outcome: testCase.expectedOutcome });
    for (const sourceKind of testCase.requiredSourceKinds) {
      expect(events.some((event) => event.type === 'delta' && event.sourceKind === sourceKind)).toBe(true);
    }
  });

  it('keeps creator candidates outside the active authority-core answer context', async () => {
    const { publishedRoot } = resolveKnowledgePaths(process.cwd());
    const snapshot = await loadActiveSnapshot(publishedRoot);
    expect(snapshot.manifest.publicationProfile).toBe('authority-core');
    expect(snapshot.creators).toEqual([]);
    expect(snapshot.actionDemos).toEqual([]);
    expect(snapshot.contentItems.every(({ origin }) => origin.kind === 'source')).toBe(true);
  });
});
