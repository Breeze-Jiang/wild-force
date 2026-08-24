import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { knowledgeSnapshotSchema } from '@wild-force/contracts/knowledge';
import type { KnowledgeSnapshot } from '@wild-force/contracts/knowledge';
import type { SqlClient, SqlPool } from './postgres-store';
import {
  backfillKnowledgeEmbeddings,
  buildAuthorityCoreClaimSegments,
  projectAuthorityCoreClaimSegments,
  type SegmentEmbeddingProvider,
} from './postgres-knowledge-index';

const VECTOR_DIMENSIONS = 1536;

async function authorityCoreSnapshot(): Promise<KnowledgeSnapshot> {
  const file = await readFile(
    path.join(
      process.cwd(),
      'content',
      'knowledge',
      'published',
      '2026-08-07.1',
      'snapshot.json',
    ),
    'utf8',
  );
  return knowledgeSnapshotSchema.parse(JSON.parse(file) as unknown);
}

function projectionPool() {
  const queries: Array<{ sql: string; values: readonly unknown[] }> = [];
  const rows = new Map<string, Record<string, unknown>>();
  const client: SqlClient = {
    async query(sql, values = []) {
      queries.push({ sql, values });
      if (sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK') return { rows: [] };
      if (sql.includes('INSERT INTO knowledge_segments')) {
        const [id, parentType, parentId, snapshotVersion, locale, ordinal, text, sourceFingerprint, segmenterVersion, createdAt] = values;
        const key = `${snapshotVersion}:${parentType}:${parentId}:${ordinal}:${segmenterVersion}`;
        rows.set(key, {
          id,
          parent_type: parentType,
          parent_id: parentId,
          snapshot_version: snapshotVersion,
          locale,
          ordinal,
          text,
          source_fingerprint: sourceFingerprint,
          segmenter_version: segmenterVersion,
          created_at: createdAt,
        });
        return { rows: [] };
      }
      if (sql.includes('SELECT id, parent_type')) {
        const [snapshotVersion, parentType, parentId, ordinal, segmenterVersion] = values;
        const row = rows.get(`${snapshotVersion}:${parentType}:${parentId}:${ordinal}:${segmenterVersion}`);
        return { rows: row ? [row] : [] };
      }
      throw new Error(`unexpected projection SQL: ${sql}`);
    },
    release() {},
  };
  const pool: SqlPool = {
    async query(sql, values = []) {
      queries.push({ sql, values });
      return { rows: [] };
    },
    async connect() {
      return client;
    },
  };
  return { pool, queries, rows };
}

function embeddingPool() {
  const queries: Array<{ sql: string; values: readonly unknown[] }> = [];
  const inserted: Array<Record<string, unknown>> = [];
  const segments = [
    { id: 'segment-a', parent_id: 'claim-a', snapshot_version: '2026-08-07.1', locale: 'zh-CN', ordinal: 0, text: '训练频率', source_fingerprint: 'sha256:a', segmenter_version: 'claim-v1' },
    { id: 'segment-b', parent_id: 'claim-b', snapshot_version: '2026-08-07.1', locale: 'zh-CN', ordinal: 0, text: '训练量', source_fingerprint: 'sha256:b', segmenter_version: 'claim-v1' },
  ];
  const client: SqlClient = {
    async query(sql, values = []) {
      queries.push({ sql, values });
      if (sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK') return { rows: [] };
      if (sql.includes('INSERT INTO knowledge_embeddings')) {
        inserted.push(Object.fromEntries([
          ['id', values[0]],
          ['segment_id', values[1]],
          ['embedding', values[8]],
        ]));
        return { rows: [] };
      }
      throw new Error(`unexpected embedding transaction SQL: ${sql}`);
    },
    release() {},
  };
  const pool: SqlPool = {
    async query(sql, values = []) {
      queries.push({ sql, values });
      if (sql.includes('SELECT id, parent_id')) return { rows: segments };
      if (sql.includes('SELECT segment_id')) {
        return { rows: [{ segment_id: 'segment-a' }] };
      }
      throw new Error(`unexpected embedding SQL: ${sql}`);
    },
    async connect() {
      return client;
    },
  };
  return { pool, queries, inserted };
}

function provider(embedSegments: SegmentEmbeddingProvider['embedSegments']) {
  return {
    provider: 'local-test',
    modelId: 'test-embedding',
    modelVersion: 'v1',
    dimensions: VECTOR_DIMENSIONS,
    embedSegments,
  } satisfies SegmentEmbeddingProvider;
}

describe('PostgreSQL knowledge segments and embedding backfill', () => {
  it('builds stable claim segments and projects them idempotently', async () => {
    const snapshot = await authorityCoreSnapshot();
    const segments = buildAuthorityCoreClaimSegments(snapshot);
    expect(segments).toHaveLength(snapshot.claims.length);
    expect(segments[0]).toMatchObject({
      parentType: 'claim',
      snapshotVersion: snapshot.manifest.version,
      locale: 'zh-CN',
      ordinal: 0,
      segmenterVersion: 'claim-v1',
    });
    expect(buildAuthorityCoreClaimSegments(snapshot)).toEqual(segments);

    const { pool, rows } = projectionPool();
    await expect(projectAuthorityCoreClaimSegments(pool, snapshot)).resolves.toMatchObject({
      snapshotVersion: snapshot.manifest.version,
      segmentCount: snapshot.claims.length,
    });
    expect(rows.size).toBe(snapshot.claims.length);
  });

  it('embeds only missing segments and writes 1536-dimensional vectors', async () => {
    const { pool, inserted, queries } = embeddingPool();
    const embedSegments = vi.fn(async (input: Parameters<SegmentEmbeddingProvider['embedSegments']>[0]) => {
      expect(input.segments.map((segment) => segment.id)).toEqual(['segment-b']);
      return [Array(VECTOR_DIMENSIONS).fill(0.25)];
    });
    const result = await backfillKnowledgeEmbeddings(pool, {
      snapshotVersion: '2026-08-07.1',
      segmenterVersion: 'claim-v1',
      provider: provider(embedSegments),
    });
    expect(result).toEqual({ selected: 2, existing: 1, generated: 1 });
    expect(embedSegments).toHaveBeenCalledOnce();
    expect(inserted).toHaveLength(1);
    expect(inserted[0]?.segment_id).toBe('segment-b');
    expect(inserted[0]?.embedding).toMatch(/^\[0\.25,0\.25,/);
    expect(queries.some(({ sql }) => sql.includes('ON CONFLICT (segment_id, provider, model_id, model_version)'))).toBe(true);
  });

  it('fails closed for provider contract errors before writing', async () => {
    const { pool, inserted } = embeddingPool();
    await expect(backfillKnowledgeEmbeddings(pool, {
      snapshotVersion: '2026-08-07.1',
      segmenterVersion: 'claim-v1',
      provider: {
        ...provider(async () => []),
        dimensions: 384,
      },
    })).rejects.toThrow('1536');
    expect(inserted).toHaveLength(0);

    const embedSegments = vi.fn(async () => []);
    await expect(backfillKnowledgeEmbeddings(pool, {
      snapshotVersion: '2026-08-07.1',
      segmenterVersion: 'claim-v1',
      provider: provider(embedSegments),
    })).rejects.toThrow('vector count mismatch');
    expect(inserted).toHaveLength(0);
  });
});
