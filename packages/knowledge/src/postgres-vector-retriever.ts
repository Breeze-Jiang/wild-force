import type { VectorHit, VectorRetriever, VectorRetrievalRequest } from './hybrid-search.ts';
import type { SqlPool } from './postgres-store.ts';

export const APPROVED_EMBEDDING_DIMENSIONS = 1536;

export type QueryEmbeddingProvider = {
  provider: string;
  modelId: string;
  modelVersion: string;
  dimensions: number;
  embedQuery(input: {
    query: string;
    signal?: AbortSignal;
  }): Promise<readonly number[]>;
};

export type PostgresVectorRetrieverOptions = {
  pool: SqlPool;
  embeddingProvider: QueryEmbeddingProvider;
};

const VECTOR_SEARCH_SQL = `
SELECT
  s.parent_id AS claim_id,
  e.embedding <=> $1::vector AS distance
FROM knowledge_embeddings e
JOIN knowledge_segments s ON s.id = e.segment_id
WHERE s.snapshot_version = $2
  AND s.parent_type = 'claim'
  AND s.parent_id = ANY($3::text[])
  AND e.provider = $4
  AND e.model_id = $5
  AND e.model_version = $6
  AND e.dimensions = $7
  AND e.distance_metric = 'cosine'
ORDER BY e.embedding <=> $1::vector ASC, s.parent_id ASC, s.ordinal ASC
LIMIT $8`;

function nonEmpty(value: string, field: string) {
  const normalized = value.trim();
  if (!normalized) throw new Error(`embedding provider ${field} must not be empty`);
  return normalized;
}

function abortError() {
  const error = new Error('Vector retrieval was aborted');
  error.name = 'AbortError';
  return error;
}

function assertRequest(input: VectorRetrievalRequest) {
  if (!input.query.trim()) throw new Error('vector retrieval query must not be empty');
  if (!input.snapshotVersion.trim()) {
    throw new Error('vector retrieval snapshotVersion must not be empty');
  }
  if (!Number.isInteger(input.limit) || input.limit < 1 || input.limit > 20) {
    throw new Error('vector retrieval limit must be an integer from 1 to 20');
  }
  if (input.allowedClaimIds.some((claimId) => !claimId.trim())) {
    throw new Error('vector retrieval allowedClaimIds must not contain empty ids');
  }
}

function serializeVector(vector: readonly number[]) {
  if (vector.length !== APPROVED_EMBEDDING_DIMENSIONS) {
    throw new Error(
      `query embedding must contain exactly ${APPROVED_EMBEDDING_DIMENSIONS} dimensions`,
    );
  }
  if (vector.some((value) => !Number.isFinite(value))) {
    throw new Error('query embedding must contain only finite numbers');
  }
  return `[${vector.join(',')}]`;
}

function numericDistance(value: unknown) {
  const numeric = typeof value === 'number'
    ? value
    : typeof value === 'string' && value.trim() !== ''
      ? Number(value)
      : Number.NaN;
  if (!Number.isFinite(numeric) || numeric < 0 || numeric > 2) {
    throw new Error('pgvector result contains an invalid distance');
  }
  return numeric;
}

function claimId(value: unknown) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error('pgvector result contains an invalid claim_id');
  }
  return value;
}

function roundSimilarity(value: number) {
  return Math.round(value * 1_000_000) / 1_000_000;
}

export function createPostgresVectorRetriever(
  options: PostgresVectorRetrieverOptions,
): VectorRetriever {
  if (!options.pool || typeof options.pool.query !== 'function') {
    throw new Error('PostgreSQL vector retriever requires a queryable pool');
  }
  if (!options.embeddingProvider || typeof options.embeddingProvider.embedQuery !== 'function') {
    throw new Error('PostgreSQL vector retriever requires an embedding provider');
  }
  const provider = nonEmpty(options.embeddingProvider.provider, 'provider');
  const modelId = nonEmpty(options.embeddingProvider.modelId, 'modelId');
  const modelVersion = nonEmpty(options.embeddingProvider.modelVersion, 'modelVersion');
  if (options.embeddingProvider.dimensions !== APPROVED_EMBEDDING_DIMENSIONS) {
    throw new Error(
      `embedding provider dimensions must equal ${APPROVED_EMBEDDING_DIMENSIONS}`,
    );
  }

  return {
    async retrieve(input): Promise<readonly VectorHit[]> {
      assertRequest(input);
      if (input.signal?.aborted) throw abortError();
      const allowedClaimIds = [...new Set(input.allowedClaimIds)].sort();
      if (allowedClaimIds.length === 0) return [];

      const queryEmbedding = await options.embeddingProvider.embedQuery({
        query: input.query,
        ...(input.signal ? { signal: input.signal } : {}),
      });
      if (input.signal?.aborted) throw abortError();
      const serializedEmbedding = serializeVector(queryEmbedding);
      const candidateLimit = Math.min(input.limit * 4, 100);
      const result = await options.pool.query(VECTOR_SEARCH_SQL, [
        serializedEmbedding,
        input.snapshotVersion,
        allowedClaimIds,
        provider,
        modelId,
        modelVersion,
        APPROVED_EMBEDDING_DIMENSIONS,
        candidateLimit,
      ]);
      if (input.signal?.aborted) throw abortError();

      const allowed = new Set(allowedClaimIds);
      const bestByClaimId = new Map<string, number>();
      for (const row of result.rows) {
        const id = claimId(row.claim_id);
        const distance = numericDistance(row.distance);
        if (!allowed.has(id)) continue;
        const similarity = 1 - distance;
        if (similarity < 0 || similarity > 1) continue;
        const previous = bestByClaimId.get(id) ?? -1;
        if (similarity > previous) bestByClaimId.set(id, similarity);
      }
      return [...bestByClaimId]
        .map(([id, similarity]) => ({
          claimId: id,
          similarity: roundSimilarity(similarity),
        }))
        .sort(
          (left, right) =>
            right.similarity - left.similarity ||
            (left.claimId < right.claimId ? -1 : left.claimId > right.claimId ? 1 : 0),
        )
        .slice(0, input.limit);
    },
  };
}
