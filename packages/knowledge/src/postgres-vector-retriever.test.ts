import { describe, expect, it, vi } from 'vitest';
import type { SqlPool } from './postgres-store';
import {
  createPostgresVectorRetriever,
  type QueryEmbeddingProvider,
} from './postgres-vector-retriever';

const VECTOR_DIMENSIONS = 1536;

function embeddingProvider(
  embedQuery: QueryEmbeddingProvider['embedQuery'],
  dimensions = VECTOR_DIMENSIONS,
): QueryEmbeddingProvider {
  return {
    provider: 'bailian',
    modelId: 'text-embedding-v4',
    modelVersion: '2026-08-08',
    dimensions,
    embedQuery,
  };
}

function fakePool(rows: Array<Record<string, unknown>> = []) {
  const query = vi.fn(async (sql: string, values?: readonly unknown[]) => {
    void sql;
    void values;
    return { rows };
  });
  const pool: SqlPool = {
    query,
    async connect() {
      throw new Error('connect must not be used by vector retrieval');
    },
  };
  return { pool, query };
}

function request(signal?: AbortSignal) {
  return {
    query: '刚开始举铁一周安排几天比较好',
    snapshotVersion: '2026-08-07.1',
    limit: 3,
    allowedClaimIds: ['claim-b', 'claim-a', 'claim-a'],
    ...(signal ? { signal } : {}),
  };
}

describe('PostgreSQL pgvector retriever', () => {
  it('rejects a provider that does not match the approved vector contract', () => {
    const { pool } = fakePool();
    expect(() => createPostgresVectorRetriever({
      pool,
      embeddingProvider: embeddingProvider(async () => [], 384),
    })).toThrow('1536');
    expect(() => createPostgresVectorRetriever({
      pool,
      embeddingProvider: {
        ...embeddingProvider(async () => []),
        modelVersion: ' ',
      },
    })).toThrow('modelVersion');
  });

  it('skips embedding and SQL when no published claim is allowed', async () => {
    const { pool, query } = fakePool();
    const embedQuery = vi.fn(async () => Array(VECTOR_DIMENSIONS).fill(0));
    const retriever = createPostgresVectorRetriever({
      pool,
      embeddingProvider: embeddingProvider(embedQuery),
    });

    await expect(retriever.retrieve({
      ...request(),
      allowedClaimIds: [],
    })).resolves.toEqual([]);
    expect(embedQuery).not.toHaveBeenCalled();
    expect(query).not.toHaveBeenCalled();
  });

  it('embeds the query and executes a parameterized cosine search', async () => {
    const vector = Array(VECTOR_DIMENSIONS).fill(0) as number[];
    vector[1] = 0.5;
    vector[2] = -0.25;
    const embedQuery = vi.fn(async () => vector);
    const { pool, query } = fakePool([
      { claim_id: 'claim-b', distance: 0.2 },
      { claim_id: 'claim-a', distance: '0.1' },
      { claim_id: 'claim-a', distance: 0.3 },
      { claim_id: 'claim-outside', distance: 0.01 },
    ]);
    const retriever = createPostgresVectorRetriever({
      pool,
      embeddingProvider: embeddingProvider(embedQuery),
    });

    await expect(retriever.retrieve(request())).resolves.toEqual([
      { claimId: 'claim-a', similarity: 0.9 },
      { claimId: 'claim-b', similarity: 0.8 },
    ]);
    expect(embedQuery).toHaveBeenCalledWith({
      query: request().query,
    });
    expect(query).toHaveBeenCalledOnce();
    const [sql, values] = query.mock.calls[0]!;
    expect(sql).toContain('e.embedding <=> $1::vector');
    expect(sql).toContain("s.parent_type = 'claim'");
    expect(sql).toContain('s.parent_id = ANY($3::text[])');
    expect(sql).toContain('e.distance_metric = \'cosine\'');
    expect(values).toEqual([
      expect.stringMatching(/^\[0,0\.5,-0\.25,/),
      '2026-08-07.1',
      ['claim-a', 'claim-b'],
      'bailian',
      'text-embedding-v4',
      '2026-08-08',
      VECTOR_DIMENSIONS,
      12,
    ]);
  });

  it('fails before SQL for malformed embeddings or cancelled work', async () => {
    const { pool, query } = fakePool();
    const malformed = createPostgresVectorRetriever({
      pool,
      embeddingProvider: embeddingProvider(async () => [0, 1]),
    });
    await expect(malformed.retrieve(request())).rejects.toThrow('1536');
    expect(query).not.toHaveBeenCalled();

    const controller = new AbortController();
    controller.abort();
    const embedQuery = vi.fn(async () => Array(VECTOR_DIMENSIONS).fill(0));
    const cancelled = createPostgresVectorRetriever({
      pool,
      embeddingProvider: embeddingProvider(embedQuery),
    });
    await expect(cancelled.retrieve(request(controller.signal))).rejects.toMatchObject({
      name: 'AbortError',
    });
    expect(embedQuery).not.toHaveBeenCalled();
  });

  it('rejects malformed database rows instead of returning unaudited hits', async () => {
    const { pool } = fakePool([{ claim_id: 'claim-a', distance: 'not-a-number' }]);
    const retriever = createPostgresVectorRetriever({
      pool,
      embeddingProvider: embeddingProvider(
        async () => Array(VECTOR_DIMENSIONS).fill(0),
      ),
    });
    await expect(retriever.retrieve(request())).rejects.toThrow('distance');
  });
});
