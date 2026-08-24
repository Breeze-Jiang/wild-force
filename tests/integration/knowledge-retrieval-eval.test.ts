import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { KnowledgeSnapshot } from '@wild-force/contracts/knowledge';
import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import cases from '../evals/knowledge-retrieval-cases.json';
import { buildCompleteFixture } from '../../tests/fixtures/knowledge/build-fixture';
import { publishSnapshot } from '../../packages/knowledge/src/publish';
import {
  searchKnowledgeHybrid,
  type VectorRetriever,
} from '../../packages/knowledge/src/hybrid-search';
import { searchKnowledge } from '../../packages/knowledge/src/search';

type RetrievalCase = (typeof cases)[number];

let temporaryRoot: string;
let snapshot: KnowledgeSnapshot;

beforeAll(async () => {
  temporaryRoot = await mkdtemp(path.join(tmpdir(), 'wild-force-retrieval-eval-'));
  snapshot = await publishSnapshot({
    bundle: buildCompleteFixture(),
    publishedRoot: path.join(temporaryRoot, 'published'),
    version: '2026-08-08.1',
    createdAt: '2026-08-08T00:00:00.000+08:00',
  });
});

afterAll(async () => {
  await rm(temporaryRoot, { recursive: true, force: true });
});

function vectorRetrieverFor(testCase: RetrievalCase): VectorRetriever {
  return {
    retrieve: async ({ allowedClaimIds }) => {
      if (!testCase.expectedTopTopic) return [];
      const claim = snapshot.claims.find(
        (candidate) =>
          candidate.topic === testCase.expectedTopTopic &&
          allowedClaimIds.includes(candidate.id),
      );
      return claim ? [{ claimId: claim.id, similarity: 0.92 }] : [];
    },
  };
}

describe('knowledge retrieval evaluation set', () => {
  it.each(cases)('$id meets its retrieval contract', async (testCase) => {
    const baseline = searchKnowledge(snapshot, { query: testCase.query });
    const result = await searchKnowledgeHybrid(
      snapshot,
      { query: testCase.query },
      testCase.mode === 'hybrid'
        ? { vectorRetriever: vectorRetrieverFor(testCase) }
        : undefined,
    );

    expect(result.response.outcome, testCase.notes).toBe(testCase.expectedOutcome);
    expect(JSON.stringify(result.response)).not.toMatch(/candidate|rejected|retired/);

    if (testCase.expectedTopTopic) {
      expect(result.response.outcome).toBe('matched');
      if (result.response.outcome !== 'matched') return;
      const topK = result.response.results.slice(0, 3);
      const recall = topK.some(({ claim }) => claim.topic === testCase.expectedTopTopic)
        ? 1
        : 0;
      expect(recall, `${testCase.id} top-k topics: ${topK.map(({ claim }) => claim.topic).join(', ')}`).toBeGreaterThanOrEqual(
        testCase.minRecallAtK ?? 0,
      );
    }

    if (testCase.mode === 'keyword') {
      expect(result.diagnostics.method).toBe('keyword');
      expect(result.response).toEqual(baseline);
    } else if (testCase.expectedOutcome === 'matched') {
      expect(result.diagnostics.method).toBe('hybrid');
      expect(result.diagnostics.vectorAvailable).toBe(true);
    }
  });

  it('is stable across repeated hybrid evaluation runs', async () => {
    const testCase = cases.find(({ id }) => id === 'frequency-colloquial')!;
    const first = await searchKnowledgeHybrid(snapshot, { query: testCase.query }, {
      vectorRetriever: vectorRetrieverFor(testCase),
    });
    const second = await searchKnowledgeHybrid(snapshot, { query: testCase.query }, {
      vectorRetriever: vectorRetrieverFor(testCase),
    });
    expect(first).toEqual(second);
  });
});
