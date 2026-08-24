import { knowledgeSnapshotSchema } from '@wild-force/contracts/knowledge';
import type { KnowledgeSnapshot } from '@wild-force/contracts/knowledge';
import { sha256 } from './fingerprint.ts';
import {
  APPROVED_EMBEDDING_DIMENSIONS,
} from './postgres-vector-retriever.ts';
import type { SqlPool } from './postgres-store.ts';

export const DEFAULT_CLAIM_SEGMENTER_VERSION = 'claim-v1';

export type KnowledgeSegment = {
  id: string;
  parentType: 'claim';
  parentId: string;
  snapshotVersion: string;
  locale: 'zh-CN';
  ordinal: number;
  text: string;
  sourceFingerprint: string;
  segmenterVersion: string;
  createdAt?: string;
};

export type SegmentEmbeddingProvider = {
  provider: string;
  modelId: string;
  modelVersion: string;
  dimensions: number;
  embedSegments(input: {
    segments: readonly KnowledgeSegment[];
    signal?: AbortSignal;
  }): Promise<readonly (readonly number[])[]>;
};

export type SegmentProjectionResult = {
  snapshotVersion: string;
  segmentCount: number;
};

export type EmbeddingBackfillResult = {
  selected: number;
  existing: number;
  generated: number;
};

type SegmentRow = {
  id: string;
  parent_id: string;
  snapshot_version: string;
  locale: string;
  ordinal: number;
  text: string;
  source_fingerprint: string;
  segmenter_version: string;
};

function nonEmpty(value: string, field: string) {
  const normalized = value.trim();
  if (!normalized) throw new Error(`${field} must not be empty`);
  return normalized;
}

function abortError() {
  const error = new Error('Knowledge embedding backfill was aborted');
  error.name = 'AbortError';
  return error;
}

function assertAuthorityCore(snapshotInput: KnowledgeSnapshot) {
  const snapshot = knowledgeSnapshotSchema.parse(snapshotInput);
  if (snapshot.manifest.publicationProfile !== 'authority-core') {
    throw new Error('only authority-core snapshots can be segmented');
  }
  if (snapshot.creators.length > 0 || snapshot.actionDemos.length > 0) {
    throw new Error('authority-core segments cannot contain creator or action-demo records');
  }
  return snapshot;
}

function claimText(claim: KnowledgeSnapshot['claims'][number]) {
  const lines = [
    claim.statementZh,
    `主题：${claim.topic}`,
    `适用人群：${claim.population.join('、')}`,
  ];
  if (claim.conditions.length > 0) lines.push(`条件：${claim.conditions.join('、')}`);
  if (claim.exclusions.length > 0) lines.push(`限制：${claim.exclusions.join('、')}`);
  lines.push(`关键词：${claim.searchKeywords.join('、')}`);
  if (claim.synonyms.length > 0) lines.push(`同义词：${claim.synonyms.join('、')}`);
  return lines.join('\n');
}

export function buildAuthorityCoreClaimSegments(
  snapshotInput: KnowledgeSnapshot,
  options: { segmenterVersion?: string } = {},
): readonly KnowledgeSegment[] {
  const snapshot = assertAuthorityCore(snapshotInput);
  const segmenterVersion = nonEmpty(
    options.segmenterVersion ?? DEFAULT_CLAIM_SEGMENTER_VERSION,
    'segmenterVersion',
  );
  return snapshot.claims.map((claim) => {
    const text = claimText(claim);
    const sourceFingerprint = sha256({ claim, segmenterVersion });
    const id = `segment-${sha256({
      snapshotVersion: snapshot.manifest.version,
      parentId: claim.id,
      segmenterVersion,
      ordinal: 0,
    }).slice(7)}`;
    return {
      id,
      parentType: 'claim' as const,
      parentId: claim.id,
      snapshotVersion: snapshot.manifest.version,
      locale: 'zh-CN' as const,
      ordinal: 0,
      text,
      sourceFingerprint,
      segmenterVersion,
      createdAt: snapshot.manifest.createdAt,
    };
  });
}

function queryRows(
  client: Pick<SqlPool, 'query'>,
  sql: string,
  values: readonly unknown[] = [],
) {
  return client.query(sql, values).then((result) => result.rows);
}

function segmentRow(row: Record<string, unknown>): SegmentRow {
  if (
    typeof row.id !== 'string' ||
    typeof row.parent_id !== 'string' ||
    typeof row.snapshot_version !== 'string' ||
    typeof row.locale !== 'string' ||
    typeof row.ordinal !== 'number' ||
    typeof row.text !== 'string' ||
    typeof row.source_fingerprint !== 'string' ||
    typeof row.segmenter_version !== 'string'
  ) {
    throw new Error('knowledge segment row is malformed');
  }
  return {
    id: row.id,
    parent_id: row.parent_id,
    snapshot_version: row.snapshot_version,
    locale: row.locale,
    ordinal: row.ordinal,
    text: row.text,
    source_fingerprint: row.source_fingerprint,
    segmenter_version: row.segmenter_version,
  };
}

function assertProjectedSegment(expected: KnowledgeSegment, row: SegmentRow | undefined) {
  if (!row) throw new Error(`knowledge segment ${expected.id} was not projected`);
  const matches =
    row.id === expected.id &&
    row.parent_id === expected.parentId &&
    row.snapshot_version === expected.snapshotVersion &&
    row.locale === expected.locale &&
    row.ordinal === expected.ordinal &&
    row.text === expected.text &&
    row.source_fingerprint === expected.sourceFingerprint &&
    row.segmenter_version === expected.segmenterVersion;
  if (!matches) throw new Error(`knowledge segment ${expected.id} is immutable and mismatched`);
}

function embeddingSegment(row: SegmentRow): KnowledgeSegment {
  return {
    id: row.id,
    parentType: 'claim',
    parentId: row.parent_id,
    snapshotVersion: row.snapshot_version,
    locale: row.locale as 'zh-CN',
    ordinal: row.ordinal,
    text: row.text,
    sourceFingerprint: row.source_fingerprint,
    segmenterVersion: row.segmenter_version,
  };
}

export async function projectAuthorityCoreClaimSegments(
  pool: SqlPool,
  snapshotInput: KnowledgeSnapshot,
  options: { segmenterVersion?: string } = {},
): Promise<SegmentProjectionResult> {
  const snapshot = assertAuthorityCore(snapshotInput);
  const segments = buildAuthorityCoreClaimSegments(snapshot, options);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const segment of segments) {
      await client.query(
        `INSERT INTO knowledge_segments
          (id, parent_type, parent_id, snapshot_version, locale, ordinal, text, source_fingerprint, segmenter_version, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         ON CONFLICT (snapshot_version, parent_type, parent_id, ordinal, segmenter_version) DO NOTHING`,
        [
          segment.id,
          segment.parentType,
          segment.parentId,
          segment.snapshotVersion,
          segment.locale,
          segment.ordinal,
          segment.text,
          segment.sourceFingerprint,
          segment.segmenterVersion,
          segment.createdAt,
        ],
      );
      const rows = await queryRows(
        client,
        `SELECT id, parent_type, parent_id, snapshot_version, locale, ordinal, text, source_fingerprint, segmenter_version
           FROM knowledge_segments
          WHERE snapshot_version = $1 AND parent_type = $2 AND parent_id = $3 AND ordinal = $4 AND segmenter_version = $5`,
        [segment.snapshotVersion, segment.parentType, segment.parentId, segment.ordinal, segment.segmenterVersion],
      );
      assertProjectedSegment(segment, rows[0] ? segmentRow(rows[0]) : undefined);
    }
    await client.query('COMMIT');
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      throw new AggregateError([error, rollbackError], 'knowledge segment projection failed and rollback did not complete');
    }
    throw error;
  } finally {
    client.release();
  }
  return { snapshotVersion: snapshot.manifest.version, segmentCount: segments.length };
}

function serializeVector(vector: readonly number[]) {
  if (vector.length !== APPROVED_EMBEDDING_DIMENSIONS) {
    throw new Error(`embedding must contain exactly ${APPROVED_EMBEDDING_DIMENSIONS} dimensions`);
  }
  if (vector.some((value) => !Number.isFinite(value))) {
    throw new Error('embedding must contain only finite numbers');
  }
  return `[${vector.join(',')}]`;
}

function assertProvider(provider: SegmentEmbeddingProvider) {
  nonEmpty(provider.provider, 'embedding provider');
  nonEmpty(provider.modelId, 'embedding modelId');
  nonEmpty(provider.modelVersion, 'embedding modelVersion');
  if (provider.dimensions !== APPROVED_EMBEDDING_DIMENSIONS) {
    throw new Error(`embedding provider dimensions must equal ${APPROVED_EMBEDDING_DIMENSIONS}`);
  }
  if (typeof provider.embedSegments !== 'function') {
    throw new Error('embedding provider must implement embedSegments');
  }
}

export async function backfillKnowledgeEmbeddings(
  pool: SqlPool,
  input: {
    snapshotVersion: string;
    segmenterVersion: string;
    provider: SegmentEmbeddingProvider;
    limit?: number;
    signal?: AbortSignal;
  },
): Promise<EmbeddingBackfillResult> {
  const snapshotVersion = nonEmpty(input.snapshotVersion, 'snapshotVersion');
  const segmenterVersion = nonEmpty(input.segmenterVersion, 'segmenterVersion');
  assertProvider(input.provider);
  const limit = input.limit ?? 1000;
  if (!Number.isInteger(limit) || limit < 1 || limit > 1000) {
    throw new Error('embedding backfill limit must be an integer from 1 to 1000');
  }
  if (input.signal?.aborted) throw abortError();

  const segmentRows = await queryRows(
    pool,
    `SELECT id, parent_id, snapshot_version, locale, ordinal, text, source_fingerprint, segmenter_version
       FROM knowledge_segments
      WHERE snapshot_version = $1 AND parent_type = 'claim' AND segmenter_version = $2
      ORDER BY ordinal, parent_id, id
      LIMIT $3`,
    [snapshotVersion, segmenterVersion, limit],
  );
  const segments = segmentRows.map(segmentRow).map(embeddingSegment);
  if (segments.length === 0) return { selected: 0, existing: 0, generated: 0 };

  const existingRows = await queryRows(
    pool,
    `SELECT segment_id
       FROM knowledge_embeddings
      WHERE segment_id = ANY($1::text[]) AND provider = $2 AND model_id = $3 AND model_version = $4`,
    [segments.map((segment) => segment.id), input.provider.provider, input.provider.modelId, input.provider.modelVersion],
  );
  const segmentIds = new Set(segments.map((segment) => segment.id));
  const existingIds = new Set<string>();
  for (const row of existingRows) {
    if (typeof row.segment_id !== 'string' || !segmentIds.has(row.segment_id)) {
      throw new Error('knowledge embedding row references an unknown selected segment');
    }
    existingIds.add(row.segment_id);
  }
  const missing = segments.filter((segment) => !existingIds.has(segment.id));
  if (missing.length === 0) return { selected: segments.length, existing: existingIds.size, generated: 0 };

  const vectors = await input.provider.embedSegments({
    segments: missing,
    ...(input.signal ? { signal: input.signal } : {}),
  });
  if (input.signal?.aborted) throw abortError();
  if (vectors.length !== missing.length) {
    throw new Error('embedding provider returned a vector count mismatch');
  }
  const serialized = vectors.map(serializeVector);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const generatedAt = new Date().toISOString();
    for (let index = 0; index < missing.length; index += 1) {
      const segment = missing[index]!;
      const vector = vectors[index]!;
      await client.query(
        `INSERT INTO knowledge_embeddings
          (id, segment_id, provider, model_id, model_version, dimensions, distance_metric, generated_at, embedding, embedding_fingerprint)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::vector, $10)
         ON CONFLICT (segment_id, provider, model_id, model_version) DO NOTHING`,
        [
          `embedding-${sha256({ segmentId: segment.id, provider: input.provider.provider, modelId: input.provider.modelId, modelVersion: input.provider.modelVersion }).slice(7)}`,
          segment.id,
          input.provider.provider,
          input.provider.modelId,
          input.provider.modelVersion,
          APPROVED_EMBEDDING_DIMENSIONS,
          'cosine',
          generatedAt,
          serialized[index],
          sha256({ segmentId: segment.id, provider: input.provider.provider, modelId: input.provider.modelId, modelVersion: input.provider.modelVersion, vector }),
        ],
      );
    }
    await client.query('COMMIT');
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      throw new AggregateError([error, rollbackError], 'knowledge embedding backfill failed and rollback did not complete');
    }
    throw error;
  } finally {
    client.release();
  }
  return { selected: segments.length, existing: existingIds.size, generated: missing.length };
}
