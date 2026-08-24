import {
  knowledgeSearchRequestSchema,
  knowledgeSearchResponseSchema,
  knowledgeSnapshotSchema,
} from '@wild-force/contracts/knowledge';
import type {
  KnowledgeSearchRequest,
  KnowledgeSearchResponse,
  KnowledgeSnapshot,
} from '@wild-force/contracts/knowledge';
import {
  buildSearchIndexes,
  buildSearchResult,
  claimMatchesKnowledgeFilters,
  normalizeKnowledgeText,
  searchKnowledge,
} from './search.ts';

const MAX_KEYWORD_SCORE = 235;

export type VectorHit = {
  claimId: string;
  similarity: number;
};

export type VectorRetrievalRequest = {
  query: string;
  snapshotVersion: string;
  topic?: KnowledgeSearchRequest['topic'];
  movement?: KnowledgeSearchRequest['movement'];
  population?: KnowledgeSearchRequest['population'];
  limit: number;
  allowedClaimIds: readonly string[];
  signal?: AbortSignal;
};

export type VectorRetriever = {
  retrieve(input: VectorRetrievalRequest): Promise<readonly VectorHit[]>;
};

export type HybridSearchOptions = {
  vectorRetriever?: VectorRetriever;
  signal?: AbortSignal;
  keywordWeight?: number;
  vectorWeight?: number;
  authorityWeight?: number;
};

export type HybridCandidateDiagnostics = {
  claimId: string;
  keywordScore: number;
  vectorScore: number;
  authorityScore: number;
  combinedScore: number;
  matchedBy: readonly ('keyword' | 'vector')[];
};

export type HybridSearchDiagnostics = {
  method: 'keyword' | 'hybrid';
  vectorAvailable: boolean;
  weights: {
    keyword: number;
    vector: number;
    authority: number;
  };
  candidates: readonly HybridCandidateDiagnostics[];
};

export type HybridSearchResult = {
  response: KnowledgeSearchResponse;
  diagnostics: HybridSearchDiagnostics;
};

function compareIds(left: string, right: string) {
  return left < right ? -1 : left > right ? 1 : 0;
}

function normalizeWeight(value: number | undefined, fallback: number) {
  return value ?? fallback;
}

function weightsOf(options: HybridSearchOptions) {
  const keyword = normalizeWeight(options.keywordWeight, 0.5);
  const vector = normalizeWeight(options.vectorWeight, 0.35);
  const authority = normalizeWeight(options.authorityWeight, 0.15);
  const values = [keyword, vector, authority];
  if (
    values.some((value) => !Number.isFinite(value) || value < 0) ||
    Math.abs(keyword + vector + authority - 1) > 0.000001
  ) {
    throw new Error('Hybrid retrieval weights must be non-negative and sum to 1');
  }
  return { keyword, vector, authority };
}

function authorityScore(result: ReturnType<typeof buildSearchResult>) {
  if (result.relations.some(({ evidenceTier }) => evidenceTier === 'A')) {
    return 1;
  }
  if (result.relations.some(({ evidenceTier }) => evidenceTier === 'B')) {
    return 0.8;
  }
  if (result.relations.some(({ evidenceTier }) => evidenceTier === 'C')) {
    return 0.4;
  }
  return 0;
}

function validVectorHits(
  hits: readonly VectorHit[],
  allowedClaimIds: ReadonlySet<string>,
) {
  const bestByClaimId = new Map<string, number>();
  for (const hit of hits) {
    if (
      !hit ||
      typeof hit.claimId !== 'string' ||
      !allowedClaimIds.has(hit.claimId) ||
      !Number.isFinite(hit.similarity) ||
      hit.similarity < 0 ||
      hit.similarity > 1
    ) {
      continue;
    }
    const previous = bestByClaimId.get(hit.claimId) ?? -1;
    if (hit.similarity > previous) bestByClaimId.set(hit.claimId, hit.similarity);
  }
  return bestByClaimId;
}

function roundScore(value: number) {
  return Math.round(value * 1_000_000) / 1_000_000;
}

function keywordDiagnostics(
  response: KnowledgeSearchResponse,
): readonly HybridCandidateDiagnostics[] {
  if (response.outcome !== 'matched') return [];
  return response.results.map(({ claim, score }) => ({
    claimId: claim.id,
    keywordScore: roundScore(Math.min(score / MAX_KEYWORD_SCORE, 1)),
    vectorScore: 0,
    authorityScore: 0,
    combinedScore: roundScore(Math.min(score / MAX_KEYWORD_SCORE, 1)),
    matchedBy: ['keyword'],
  }));
}

export async function searchKnowledgeHybrid(
  snapshotInput: KnowledgeSnapshot,
  requestInput: KnowledgeSearchRequest,
  options: HybridSearchOptions = {},
): Promise<HybridSearchResult> {
  const snapshot = knowledgeSnapshotSchema.parse(snapshotInput);
  const request = knowledgeSearchRequestSchema.parse(requestInput);
  const weights = weightsOf(options);
  const baseline = searchKnowledge(snapshot, { ...request, limit: 20 });

  if (baseline.outcome === 'medical-safety-boundary') {
    return {
      response: baseline,
      diagnostics: {
        method: 'keyword',
        vectorAvailable: false,
        weights,
        candidates: [],
      },
    };
  }

  const baselineById = new Map(
    baseline.outcome === 'matched'
      ? baseline.results.map((result) => [result.claim.id, result.score])
      : [],
  );
  if (!options.vectorRetriever) {
    return {
      response: searchKnowledge(snapshot, request),
      diagnostics: {
        method: 'keyword',
        vectorAvailable: false,
        weights,
        candidates: keywordDiagnostics(baseline),
      },
    };
  }

  const allowedClaims = snapshot.claims.filter((claim) =>
    claimMatchesKnowledgeFilters(claim, request),
  );
  const allowedClaimIds = new Set(allowedClaims.map((claim) => claim.id));
  const vectorHits = await options.vectorRetriever.retrieve({
    query: request.query,
    snapshotVersion: snapshot.manifest.version,
    topic: request.topic,
    movement: request.movement,
    population: request.population,
    limit: 20,
    allowedClaimIds: [...allowedClaimIds].sort(compareIds),
    ...(options.signal ? { signal: options.signal } : {}),
  });
  const vectorById = validVectorHits(vectorHits, allowedClaimIds);
  const claimsById = new Map(allowedClaims.map((claim) => [claim.id, claim]));
  const candidateIds = new Set([...baselineById.keys(), ...vectorById.keys()]);
  const indexes = buildSearchIndexes(snapshot);
  const candidates = [...candidateIds]
    .sort(compareIds)
    .flatMap((claimId) => {
      const claim = claimsById.get(claimId);
      if (!claim) return [];
      const keywordScore = Math.min(
        (baselineById.get(claimId) ?? 0) / MAX_KEYWORD_SCORE,
        1,
      );
      const vectorScore = vectorById.get(claimId) ?? 0;
      const result = buildSearchResult(indexes, claim, 0, request.movement);
      const evidenceScore = authorityScore(result);
      const combinedScore = roundScore(
        keywordScore * weights.keyword +
          vectorScore * weights.vector +
          evidenceScore * weights.authority,
      );
      if (combinedScore <= 0) return [];
      const matchedBy = [
        ...(keywordScore > 0 ? (['keyword'] as const) : []),
        ...(vectorScore > 0 ? (['vector'] as const) : []),
      ];
      return [
        {
          claim,
          keywordScore: roundScore(keywordScore),
          vectorScore: roundScore(vectorScore),
          authorityScore: roundScore(evidenceScore),
          combinedScore,
          matchedBy,
        },
      ];
    })
    .sort(
      (left, right) =>
        right.combinedScore - left.combinedScore ||
        compareIds(left.claim.id, right.claim.id),
    );

  if (candidates.length === 0) {
    return {
      response: searchKnowledge(snapshot, request),
      diagnostics: {
        method: 'hybrid',
        vectorAvailable: true,
        weights,
        candidates: [],
      },
    };
  }

  const results = candidates.slice(0, request.limit).map((candidate) =>
    buildSearchResult(indexes, candidate.claim, candidate.combinedScore * 100, request.movement),
  );
  const response = knowledgeSearchResponseSchema.parse({
    outcome: 'matched' as const,
    snapshotVersion: snapshot.manifest.version,
    query: request.query,
    interpretation:
      baseline.outcome === 'matched'
        ? baseline.interpretation
        : {
            normalizedTerms: normalizeKnowledgeText(request.query)
              .split(' ')
              .filter(Boolean),
            topics: [...new Set(results.map(({ claim }) => claim.topic))].sort(
              compareIds,
            ),
            movements: [
              ...new Set(results.flatMap(({ claim }) => claim.relatedMovementIds)),
            ].sort(compareIds),
          },
    results,
  });

  return {
    response,
    diagnostics: {
      method: 'hybrid',
      vectorAvailable: true,
      weights,
      candidates: candidates.map(({ claim, ...diagnostic }) => ({
        claimId: claim.id,
        ...diagnostic,
      })),
    },
  };
}
