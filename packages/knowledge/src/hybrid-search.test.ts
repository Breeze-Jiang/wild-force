import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { KnowledgeSnapshot } from '@wild-force/contracts/knowledge';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { buildCompleteFixture } from '../../../tests/fixtures/knowledge/build-fixture';
import { publishSnapshot } from './publish';
import { searchKnowledge } from './search';
import {
  searchKnowledgeHybrid,
  type VectorRetriever,
} from './hybrid-search';

let temporaryRoot: string;
let snapshot: KnowledgeSnapshot;

beforeAll(async () => {
  temporaryRoot = await mkdtemp(path.join(tmpdir(), 'wild-force-hybrid-'));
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

function vectorRetrieverFor(
  hits: readonly { claimId: string; similarity: number }[],
): VectorRetriever {
  return {
    retrieve: vi.fn(async () => hits),
  };
}

describe('hybrid published knowledge search', () => {
  it('uses a vector candidate to recover a colloquial query missed by keywords', async () => {
    const frequencyClaim = snapshot.claims.find(
      ({ topic }) => topic === 'training-frequency',
    )!;
    const request = { query: '刚开始举铁一周安排几天比较好', limit: 3 };
    expect(searchKnowledge(snapshot, request).outcome).toBe(
      'insufficient-evidence',
    );

    const result = await searchKnowledgeHybrid(snapshot, request, {
      vectorRetriever: vectorRetrieverFor([
        { claimId: frequencyClaim.id, similarity: 0.92 },
      ]),
    });

    expect(result.response.outcome).toBe('matched');
    if (result.response.outcome !== 'matched') return;
    expect(result.response.results[0]!.claim.id).toBe(frequencyClaim.id);
    expect(result.diagnostics.method).toBe('hybrid');
    expect(result.diagnostics.candidates[0]).toMatchObject({
      claimId: frequencyClaim.id,
      keywordScore: 0,
      vectorScore: 0.92,
      matchedBy: ['vector'],
    });
  });

  it('keeps deterministic claim-id ordering when combined scores tie', async () => {
    const claims = snapshot.claims.slice(0, 2).sort((left, right) =>
      left.id < right.id ? -1 : left.id > right.id ? 1 : 0,
    );
    const result = await searchKnowledgeHybrid(
      snapshot,
      { query: '没有词法命中的口语表达', limit: 2 },
      {
        vectorRetriever: vectorRetrieverFor(
          claims.map(({ id }) => ({ claimId: id, similarity: 0.8 })),
        ),
      },
    );
    expect(result.response.outcome).toBe('matched');
    if (result.response.outcome !== 'matched') return;
    expect(result.response.results.map(({ claim }) => claim.id)).toEqual(
      claims.map(({ id }) => id),
    );
  });

  it('reports an explicit keyword-only fallback when no vector retriever exists', async () => {
    const baseline = searchKnowledge(snapshot, {
      query: 'training-frequency',
      limit: 3,
    });
    const result = await searchKnowledgeHybrid(snapshot, {
      query: 'training-frequency',
      limit: 3,
    });
    expect(result.response).toEqual(baseline);
    expect(result.diagnostics.method).toBe('keyword');
    expect(result.diagnostics.vectorAvailable).toBe(false);
  });

  it('returns the medical boundary before invoking vector retrieval', async () => {
    const vectorRetriever = vectorRetrieverFor([
      { claimId: snapshot.claims[0]!.id, similarity: 1 },
    ]);
    const result = await searchKnowledgeHybrid(
      snapshot,
      { query: '膝盖疼怎么康复', limit: 8 },
      { vectorRetriever },
    );
    expect(result.response.outcome).toBe('medical-safety-boundary');
    expect(vectorRetriever.retrieve).not.toHaveBeenCalled();
  });

  it('ignores unknown and out-of-filter vector claim ids', async () => {
    const frequencyClaim = snapshot.claims.find(
      ({ topic }) => topic === 'training-frequency',
    )!;
    const proteinClaim = snapshot.claims.find(
      ({ topic }) => topic === 'protein',
    )!;
    const result = await searchKnowledgeHybrid(
      snapshot,
      {
        query: '口语化频率问题',
        topic: 'training-frequency',
        limit: 3,
      },
      {
        vectorRetriever: vectorRetrieverFor([
          { claimId: 'unknown-claim', similarity: 1 },
          { claimId: proteinClaim.id, similarity: 0.99 },
          { claimId: frequencyClaim.id, similarity: 0.8 },
        ]),
      },
    );
    expect(result.response.outcome).toBe('matched');
    if (result.response.outcome !== 'matched') return;
    expect(result.response.results.some(({ claim }) => claim.id === proteinClaim.id)).toBe(false);
    expect(
      result.response.results.every(({ claim }) => claim.topic === 'training-frequency'),
    ).toBe(true);
    expect(result.response.results.some(({ claim }) => claim.id === frequencyClaim.id)).toBe(true);
  });
});
