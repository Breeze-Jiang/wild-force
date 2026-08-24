import {
  knowledgeSnapshotSchema,
} from '@wild-force/contracts/knowledge';
import type {
  ContentItem,
  EvidenceRelation,
  KnowledgeClaim,
  KnowledgeSearchRequest,
  KnowledgeSearchResponse,
  KnowledgeSnapshot,
  ReviewRecord,
  SourceRecord,
} from '@wild-force/contracts/knowledge';
import { computeSnapshotFingerprint } from './fingerprint.ts';
import { searchKnowledgeHybrid } from './hybrid-search.ts';
import type { VectorRetriever } from './hybrid-search.ts';
import type { KnowledgeStore } from './store.ts';

type QueryResult = { rows: Array<Record<string, unknown>> };

export type SqlClient = {
  query(sql: string, values?: readonly unknown[]): Promise<QueryResult>;
  release(): void;
};

export type SqlPool = {
  query(sql: string, values?: readonly unknown[]): Promise<QueryResult>;
  connect(): Promise<SqlClient>;
};

export type ProjectionResult = {
  snapshotVersion: string;
  counts: {
    sources: number;
    contentItems: number;
    claims: number;
    evidenceRelations: number;
    reviews: number;
  };
};

const RECORD_TYPES = {
  creators: 'creator',
  sources: 'source',
  contentItems: 'content-item',
  claims: 'claim',
  evidenceRelations: 'evidence-relation',
  actionDemos: 'action-demo',
  reviews: 'review',
} as const;

function timestamp(value: unknown, field: string): string {
  if (typeof value !== 'string' && !(value instanceof Date)) {
    throw new Error(`database row has an invalid ${field} timestamp`);
  }
  if (value instanceof Date) {
    // The authority-core snapshot is authored in China Standard Time for
    // source/relation/review records. PostgreSQL's timestamptz parser returns
    // Date objects in UTC, so restore the contract's stable representation.
    if (field === 'created_at') return value.toISOString();
    const shifted = new Date(value.getTime() + 8 * 60 * 60 * 1000)
      .toISOString()
      .replace('Z', '');
    const date = shifted.slice(0, 10);
    const clock = shifted.slice(11);
    const withMilliseconds = field === 'occurred_at';
    return `${date}T${withMilliseconds ? clock.slice(0, 12) : clock.slice(0, 8)}+08:00`;
  }
  return value;
}

function optionalTimestamp(value: unknown, field: string): string | undefined {
  if (value === null || value === undefined) return undefined;
  return timestamp(value, field);
}

function asString(value: unknown, field: string): string {
  if (typeof value !== 'string') throw new Error(`database row has an invalid ${field}`);
  return value;
}

function asStringArray(value: unknown, field: string): string[] {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    throw new Error(`database row has an invalid ${field}`);
  }
  return [...value];
}

function asBoolean(value: unknown, field: string): boolean {
  if (typeof value !== 'boolean') throw new Error(`database row has an invalid ${field}`);
  return value;
}

function extractionMethod(value: ContentItem['extractionMethod']): string {
  // The relational enum intentionally uses storage/licence language. The
  // contract's project-summary is the safe, metadata-only projection.
  return value === 'project-summary' ? 'permitted-excerpt' : 'metadata-only';
}

function restoreExtractionMethod(value: unknown): ContentItem['extractionMethod'] {
  const method = asString(value, 'extraction_method');
  if (method === 'permitted-excerpt') return 'project-summary';
  if (method === 'manual-transcription') return 'manual-transcription';
  return 'project-summary';
}

function affectedRecordType(
  id: string,
  snapshot: KnowledgeSnapshot,
): string {
  const groups: Array<[string, readonly string[]]> = [
    [RECORD_TYPES.creators, snapshot.creators.map((record) => record.id)],
    [RECORD_TYPES.sources, snapshot.sources.map((record) => record.id)],
    [RECORD_TYPES.contentItems, snapshot.contentItems.map((record) => record.id)],
    [RECORD_TYPES.claims, snapshot.claims.map((record) => record.id)],
    [RECORD_TYPES.evidenceRelations, snapshot.evidenceRelations.map((record) => record.id)],
    [RECORD_TYPES.actionDemos, snapshot.actionDemos.map((record) => record.id)],
    [RECORD_TYPES.reviews, snapshot.reviews.map((record) => record.id)],
  ];
  const match = groups.find(([, ids]) => ids.includes(id));
  if (!match) throw new Error(`review target ${id} is not present in snapshot`);
  return match[0];
}

async function queryRows(
  client: Pick<SqlPool, 'query'>,
  sql: string,
  values: readonly unknown[] = [],
): Promise<Array<Record<string, unknown>>> {
  return (await client.query(sql, values)).rows;
}

async function upsertSnapshotRecords(
  client: Pick<SqlPool, 'query'>,
  snapshot: KnowledgeSnapshot,
): Promise<void> {
  const groups: Array<[string, readonly string[]]> = [
    [RECORD_TYPES.creators, snapshot.creators.map((record) => record.id)],
    [RECORD_TYPES.sources, snapshot.sources.map((record) => record.id)],
    [RECORD_TYPES.contentItems, snapshot.contentItems.map((record) => record.id)],
    [RECORD_TYPES.claims, snapshot.claims.map((record) => record.id)],
    [RECORD_TYPES.evidenceRelations, snapshot.evidenceRelations.map((record) => record.id)],
    [RECORD_TYPES.actionDemos, snapshot.actionDemos.map((record) => record.id)],
    [RECORD_TYPES.reviews, snapshot.reviews.map((record) => record.id)],
  ];
  for (const [recordType, ids] of groups) {
    for (const [ordinal, recordId] of ids.entries()) {
      await client.query(
        `INSERT INTO knowledge_snapshot_records (snapshot_version, record_type, record_id, ordinal)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (snapshot_version, record_type, record_id)
         DO UPDATE SET ordinal = EXCLUDED.ordinal`,
        [snapshot.manifest.version, recordType, recordId, ordinal],
      );
    }
  }
}

export async function projectAuthorityCoreSnapshot(
  pool: SqlPool,
  input: KnowledgeSnapshot,
): Promise<ProjectionResult> {
  const snapshot = knowledgeSnapshotSchema.parse(input);
  if (snapshot.manifest.publicationProfile !== 'authority-core') {
    throw new Error('only authority-core snapshots can be projected by this adapter');
  }
  if (snapshot.creators.length > 0 || snapshot.actionDemos.length > 0) {
    throw new Error('authority-core projection cannot contain creator or action-demo records');
  }
  if (computeSnapshotFingerprint(snapshot) !== snapshot.manifest.snapshotFingerprint) {
    throw new Error('authority-core snapshot fingerprint is invalid');
  }
  for (const review of snapshot.reviews) {
    if (new Set(review.affectedIds).size !== review.affectedIds.length) {
      throw new Error(`review ${review.id} contains duplicate affectedIds`);
    }
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const now = new Date().toISOString();
    const existingSnapshotRows = await queryRows(
      client,
      `SELECT snapshot_fingerprint FROM knowledge_snapshots WHERE version = $1`,
      [snapshot.manifest.version],
    );
    const existingSnapshot = existingSnapshotRows[0];
    if (existingSnapshot) {
      const existingFingerprint = asString(existingSnapshot.snapshot_fingerprint, 'snapshot_fingerprint');
      if (existingFingerprint !== snapshot.manifest.snapshotFingerprint) {
        throw new Error(`snapshot version ${snapshot.manifest.version} is immutable`);
      }
      const existingReviewRows = await queryRows(
        client,
        `SELECT record_id FROM knowledge_snapshot_records
          WHERE snapshot_version = $1 AND record_type = $2`,
        [snapshot.manifest.version, RECORD_TYPES.reviews],
      );
      const existingReviewIds = existingReviewRows.map((row) => asString(row.record_id, 'record_id'));
      if (existingReviewIds.length > 0) {
        await client.query(
          `DELETE FROM knowledge_review_targets WHERE review_id = ANY($1::text[])`,
          [existingReviewIds],
        );
      }
      await client.query(
        `DELETE FROM knowledge_snapshot_fingerprints WHERE snapshot_version = $1`,
        [snapshot.manifest.version],
      );
      await client.query(
        `DELETE FROM knowledge_snapshot_records WHERE snapshot_version = $1`,
        [snapshot.manifest.version],
      );
    }
    await client.query(
      `INSERT INTO knowledge_snapshots
        (version, created_at, schema_version, publication_profile, previous_version, validation_summary, snapshot_fingerprint)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (version) DO UPDATE SET
         created_at = EXCLUDED.created_at,
         schema_version = EXCLUDED.schema_version,
         publication_profile = EXCLUDED.publication_profile,
         previous_version = EXCLUDED.previous_version,
         validation_summary = EXCLUDED.validation_summary,
         snapshot_fingerprint = EXCLUDED.snapshot_fingerprint`,
      [
        snapshot.manifest.version,
        snapshot.manifest.createdAt,
        snapshot.manifest.schemaVersion,
        snapshot.manifest.publicationProfile,
        snapshot.manifest.previousVersion,
        JSON.stringify(snapshot.manifest.validationSummary),
        snapshot.manifest.snapshotFingerprint,
      ],
    );

    for (const source of snapshot.sources) {
      await client.query(
        `INSERT INTO knowledge_sources
          (id, kind, tier, authors_or_institution, title, original_url, publication_label, language,
           publisher_domain, retrieved_at, last_verified_at, content_fingerprint, license_use_note,
           full_content_storage_permitted, review_state, population, geography, applicability, topic_tags,
           created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$20)
         ON CONFLICT (id) DO UPDATE SET
           kind=EXCLUDED.kind, tier=EXCLUDED.tier, authors_or_institution=EXCLUDED.authors_or_institution,
           title=EXCLUDED.title, original_url=EXCLUDED.original_url, publication_label=EXCLUDED.publication_label,
           language=EXCLUDED.language, publisher_domain=EXCLUDED.publisher_domain, retrieved_at=EXCLUDED.retrieved_at,
           last_verified_at=EXCLUDED.last_verified_at, content_fingerprint=EXCLUDED.content_fingerprint,
           license_use_note=EXCLUDED.license_use_note, full_content_storage_permitted=EXCLUDED.full_content_storage_permitted,
           review_state=EXCLUDED.review_state, population=EXCLUDED.population, geography=EXCLUDED.geography,
           applicability=EXCLUDED.applicability, topic_tags=EXCLUDED.topic_tags, updated_at=EXCLUDED.updated_at`,
        [
          source.id, source.kind, source.tier, source.authorsOrInstitution, source.title, source.originalUrl,
          source.publicationLabel ?? null, source.language, source.publisherDomain, source.retrievedAt,
          source.lastVerifiedAt, source.contentFingerprint, source.licenseUseNote, source.fullContentStoragePermitted,
          source.reviewState, source.population, source.geography, source.applicability, source.topicTags, now,
        ],
      );
    }

    for (const claim of snapshot.claims) {
      await client.query(
        `INSERT INTO knowledge_claims
          (id, statement_zh, statement_original, topic, population, conditions, exclusions, risk, claim_type,
           evidence_strength, publication_state, reviewer_decision, single_source_rationale, search_keywords,
           synonyms, related_movement_ids, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$17)
         ON CONFLICT (id) DO UPDATE SET
           statement_zh=EXCLUDED.statement_zh, statement_original=EXCLUDED.statement_original, topic=EXCLUDED.topic,
           population=EXCLUDED.population, conditions=EXCLUDED.conditions, exclusions=EXCLUDED.exclusions,
           risk=EXCLUDED.risk, claim_type=EXCLUDED.claim_type, evidence_strength=EXCLUDED.evidence_strength,
           publication_state=EXCLUDED.publication_state, reviewer_decision=EXCLUDED.reviewer_decision,
           single_source_rationale=EXCLUDED.single_source_rationale, search_keywords=EXCLUDED.search_keywords,
           synonyms=EXCLUDED.synonyms, related_movement_ids=EXCLUDED.related_movement_ids, updated_at=EXCLUDED.updated_at`,
        [
          claim.id, claim.statementZh, claim.statementOriginal ?? null, claim.topic, claim.population,
          claim.conditions, claim.exclusions, claim.risk, claim.claimType, claim.evidenceStrength,
          claim.publicationState, claim.reviewerDecision, claim.singleSourceRationale ?? null,
          claim.searchKeywords, claim.synonyms, claim.relatedMovementIds, now,
        ],
      );
    }

    for (const content of snapshot.contentItems) {
      if (content.origin.kind !== 'source') {
        throw new Error('authority-core content must originate from a source');
      }
      await client.query(
        `INSERT INTO knowledge_content_items
          (id, title, published_at, original_url, availability, excerpt, summary_zh, content_fingerprint,
           extraction_method, commercial_content, risk, review_state, content_kind, source_id, creator_id,
           created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,NULL,$15,$15)
         ON CONFLICT (id) DO UPDATE SET
           title=EXCLUDED.title, published_at=EXCLUDED.published_at, original_url=EXCLUDED.original_url,
           availability=EXCLUDED.availability, excerpt=EXCLUDED.excerpt, summary_zh=EXCLUDED.summary_zh,
           content_fingerprint=EXCLUDED.content_fingerprint, extraction_method=EXCLUDED.extraction_method,
           commercial_content=EXCLUDED.commercial_content, risk=EXCLUDED.risk, review_state=EXCLUDED.review_state,
           content_kind=EXCLUDED.content_kind, source_id=EXCLUDED.source_id, creator_id=EXCLUDED.creator_id,
           updated_at=EXCLUDED.updated_at`,
        [
          content.id, content.title, content.publishedAt ?? null, content.originalUrl, content.availability,
          content.excerpt ?? null, content.summaryZh, content.contentFingerprint, extractionMethod(content.extractionMethod),
          content.commercialContent, content.risk, content.reviewState, content.contentKind, content.origin.sourceId, now,
        ],
      );
    }

    for (const relation of snapshot.evidenceRelations) {
      await client.query(
        `INSERT INTO knowledge_evidence_relations
          (id, claim_id, content_item_id, relation, supported_scope, evidence_excerpt, reviewer_note,
           evidence_tier, verified_at, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
         ON CONFLICT (id) DO UPDATE SET claim_id=EXCLUDED.claim_id, content_item_id=EXCLUDED.content_item_id,
           relation=EXCLUDED.relation, supported_scope=EXCLUDED.supported_scope, evidence_excerpt=EXCLUDED.evidence_excerpt,
           reviewer_note=EXCLUDED.reviewer_note, evidence_tier=EXCLUDED.evidence_tier, verified_at=EXCLUDED.verified_at`,
        [
          relation.id, relation.claimId, relation.contentItemId, relation.relation, relation.supportedScope,
          relation.evidenceExcerpt, relation.reviewerNote, relation.evidenceTier, relation.verifiedAt, now,
        ],
      );
    }

    for (const review of snapshot.reviews) {
      await client.query(
        `INSERT INTO knowledge_reviews (id, actor, action, occurred_at, occurred_at_original, reason, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT (id) DO UPDATE SET actor=EXCLUDED.actor, action=EXCLUDED.action,
           occurred_at=EXCLUDED.occurred_at, occurred_at_original=EXCLUDED.occurred_at_original, reason=EXCLUDED.reason`,
        [review.id, review.actor, review.action, review.occurredAt, review.occurredAt, review.reason, now],
      );
      for (const [ordinal, affectedId] of review.affectedIds.entries()) {
        await client.query(
          `INSERT INTO knowledge_review_targets (review_id, record_type, record_id, ordinal)
           VALUES ($1,$2,$3,$4)
           ON CONFLICT (review_id, record_type, record_id)
           DO UPDATE SET ordinal = EXCLUDED.ordinal`,
          [review.id, affectedRecordType(affectedId, snapshot), affectedId, ordinal],
        );
      }
    }

    await upsertSnapshotRecords(client, snapshot);
    for (const [recordId, fingerprint] of Object.entries(snapshot.manifest.contentFingerprints)) {
      const recordType = snapshot.sources.some((record) => record.id === recordId)
        ? RECORD_TYPES.sources
        : RECORD_TYPES.contentItems;
      await client.query(
        `INSERT INTO knowledge_snapshot_fingerprints (snapshot_version, record_type, record_id, fingerprint)
         VALUES ($1,$2,$3,$4)
         ON CONFLICT (snapshot_version, record_type, record_id) DO UPDATE SET fingerprint=EXCLUDED.fingerprint`,
        [snapshot.manifest.version, recordType, recordId, fingerprint],
      );
    }
    await client.query(
      `INSERT INTO knowledge_active_pointer (singleton_id, snapshot_version, updated_at)
       VALUES (1, $1, $2)
       ON CONFLICT (singleton_id) DO UPDATE SET snapshot_version=EXCLUDED.snapshot_version, updated_at=EXCLUDED.updated_at`,
      [snapshot.manifest.version, now],
    );
    await client.query('COMMIT');
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      throw new AggregateError([error, rollbackError], 'knowledge projection failed and rollback did not complete');
    }
    throw error;
  } finally {
    client.release();
  }

  return {
    snapshotVersion: snapshot.manifest.version,
    counts: {
      sources: snapshot.sources.length,
      contentItems: snapshot.contentItems.length,
      claims: snapshot.claims.length,
      evidenceRelations: snapshot.evidenceRelations.length,
      reviews: snapshot.reviews.length,
    },
  };
}

type OrderedRows = Array<Record<string, unknown>>;

async function readOrderedRows(
  pool: SqlPool,
  table: string,
  recordType: string,
  version: string,
  columns = '*',
): Promise<OrderedRows> {
  return queryRows(
    pool,
    `SELECT t.${columns === '*' ? '*' : columns}, r.ordinal
       FROM ${table} t
       JOIN knowledge_snapshot_records r ON r.record_id = t.id
      WHERE r.snapshot_version = $1 AND r.record_type = $2
      ORDER BY r.ordinal`,
    [version, recordType],
  );
}

export async function loadActiveSnapshotFromPostgres(
  pool: SqlPool,
): Promise<KnowledgeSnapshot> {
  const pointerRows = await queryRows(
    pool,
    `SELECT snapshot_version FROM knowledge_active_pointer WHERE singleton_id = 1`,
  );
  const pointer = pointerRows[0];
  if (!pointer) throw new Error('no active knowledge snapshot is projected');
  const version = asString(pointer.snapshot_version, 'snapshot_version');
  const snapshotRows = await queryRows(
    pool,
    `SELECT version, created_at, schema_version, publication_profile, previous_version, validation_summary, snapshot_fingerprint
       FROM knowledge_snapshots WHERE version = $1`,
    [version],
  );
  const metadata = snapshotRows[0];
  if (!metadata) throw new Error('active knowledge snapshot metadata is missing');

  const sourceRows = await readOrderedRows(pool, 'knowledge_sources', RECORD_TYPES.sources, version);
  const contentRows = await readOrderedRows(pool, 'knowledge_content_items', RECORD_TYPES.contentItems, version);
  const claimRows = await readOrderedRows(pool, 'knowledge_claims', RECORD_TYPES.claims, version);
  const relationRows = await readOrderedRows(pool, 'knowledge_evidence_relations', RECORD_TYPES.evidenceRelations, version);
  const reviewRows = await readOrderedRows(pool, 'knowledge_reviews', RECORD_TYPES.reviews, version);
  const targetRows = await queryRows(
    pool,
    `SELECT review_id, record_type, record_id FROM knowledge_review_targets
      WHERE review_id = ANY($1::text[]) ORDER BY review_id, ordinal, record_type, record_id`,
    [reviewRows.map((row) => asString(row.id, 'review id'))],
  );
  const targets = new Map<string, string[]>();
  for (const row of targetRows) {
    const reviewId = asString(row.review_id, 'review_id');
    const recordId = asString(row.record_id, 'record_id');
    const list = targets.get(reviewId) ?? [];
    list.push(recordId);
    targets.set(reviewId, list);
  }
  const fingerprintRows = await queryRows(
    pool,
    `SELECT record_type, record_id, fingerprint FROM knowledge_snapshot_fingerprints WHERE snapshot_version = $1 ORDER BY record_type, record_id`,
    [version],
  );
  const contentFingerprints: Record<string, string> = {};
  for (const row of fingerprintRows) {
    contentFingerprints[asString(row.record_id, 'record_id')] = asString(row.fingerprint, 'fingerprint');
  }

  const sources: SourceRecord[] = sourceRows.map((row) => ({
    id: asString(row.id, 'id'),
    kind: asString(row.kind, 'kind') as SourceRecord['kind'],
    tier: asString(row.tier, 'tier') as SourceRecord['tier'],
    authorsOrInstitution: asStringArray(row.authors_or_institution, 'authors_or_institution'),
    title: asString(row.title, 'title'),
    originalUrl: asString(row.original_url, 'original_url'),
    ...(row.publication_label === null ? {} : { publicationLabel: asString(row.publication_label, 'publication_label') }),
    language: asString(row.language, 'language') as SourceRecord['language'],
    publisherDomain: asString(row.publisher_domain, 'publisher_domain'),
    retrievedAt: timestamp(row.retrieved_at, 'retrieved_at'),
    contentFingerprint: asString(row.content_fingerprint, 'content_fingerprint'),
    lastVerifiedAt: timestamp(row.last_verified_at, 'last_verified_at'),
    licenseUseNote: asString(row.license_use_note, 'license_use_note'),
    fullContentStoragePermitted: asBoolean(row.full_content_storage_permitted, 'full_content_storage_permitted'),
    reviewState: asString(row.review_state, 'review_state') as SourceRecord['reviewState'],
    population: asStringArray(row.population, 'population'),
    geography: asStringArray(row.geography, 'geography'),
    applicability: asStringArray(row.applicability, 'applicability'),
    topicTags: asStringArray(row.topic_tags, 'topic_tags'),
  }));

  const contentItems: ContentItem[] = contentRows.map((row) => {
    const sourceId = row.source_id === null ? undefined : asString(row.source_id, 'source_id');
    if (!sourceId) throw new Error('authority-core content row is missing source_id');
    return {
      id: asString(row.id, 'id'),
      title: asString(row.title, 'title'),
      ...(optionalTimestamp(row.published_at, 'published_at') ? { publishedAt: optionalTimestamp(row.published_at, 'published_at') } : {}),
      originalUrl: asString(row.original_url, 'original_url'),
      availability: asString(row.availability, 'availability') as ContentItem['availability'],
      ...(row.excerpt === null ? {} : { excerpt: asString(row.excerpt, 'excerpt') }),
      summaryZh: asString(row.summary_zh, 'summary_zh'),
      contentFingerprint: asString(row.content_fingerprint, 'content_fingerprint'),
      extractionMethod: restoreExtractionMethod(row.extraction_method),
      commercialContent: asBoolean(row.commercial_content, 'commercial_content'),
      risk: asString(row.risk, 'risk') as ContentItem['risk'],
      reviewState: asString(row.review_state, 'review_state') as ContentItem['reviewState'],
      origin: { kind: 'source', sourceId },
      contentKind: asString(row.content_kind, 'content_kind') as 'document' | 'web-page',
    };
  });

  const claims: KnowledgeClaim[] = claimRows.map((row) => ({
    id: asString(row.id, 'id'),
    statementZh: asString(row.statement_zh, 'statement_zh'),
    ...(row.statement_original === null ? {} : { statementOriginal: asString(row.statement_original, 'statement_original') }),
    topic: asString(row.topic, 'topic'),
    population: asStringArray(row.population, 'population'),
    conditions: asStringArray(row.conditions, 'conditions'),
    exclusions: asStringArray(row.exclusions, 'exclusions'),
    risk: asString(row.risk, 'risk') as KnowledgeClaim['risk'],
    claimType: asString(row.claim_type, 'claim_type') as KnowledgeClaim['claimType'],
    evidenceStrength: asString(row.evidence_strength, 'evidence_strength') as KnowledgeClaim['evidenceStrength'],
    publicationState: asString(row.publication_state, 'publication_state') as KnowledgeClaim['publicationState'],
    reviewerDecision: asString(row.reviewer_decision, 'reviewer_decision') as KnowledgeClaim['reviewerDecision'],
    ...(row.single_source_rationale === null ? {} : { singleSourceRationale: asString(row.single_source_rationale, 'single_source_rationale') }),
    searchKeywords: asStringArray(row.search_keywords, 'search_keywords'),
    synonyms: asStringArray(row.synonyms, 'synonyms'),
    relatedMovementIds: asStringArray(row.related_movement_ids, 'related_movement_ids'),
  }));

  const evidenceRelations: EvidenceRelation[] = relationRows.map((row) => ({
    id: asString(row.id, 'id'),
    claimId: asString(row.claim_id, 'claim_id'),
    contentItemId: asString(row.content_item_id, 'content_item_id'),
    relation: asString(row.relation, 'relation') as EvidenceRelation['relation'],
    supportedScope: asString(row.supported_scope, 'supported_scope'),
    evidenceExcerpt: asString(row.evidence_excerpt, 'evidence_excerpt'),
    reviewerNote: asString(row.reviewer_note, 'reviewer_note'),
    evidenceTier: asString(row.evidence_tier, 'evidence_tier') as EvidenceRelation['evidenceTier'],
    verifiedAt: timestamp(row.verified_at, 'verified_at'),
  }));

  const reviews: ReviewRecord[] = reviewRows.map((row) => ({
    id: asString(row.id, 'id'),
    actor: asString(row.actor, 'actor'),
    action: asString(row.action, 'action') as ReviewRecord['action'],
    occurredAt: row.occurred_at_original === null || row.occurred_at_original === undefined
      ? timestamp(row.occurred_at, 'occurred_at')
      : asString(row.occurred_at_original, 'occurred_at_original'),
    reason: asString(row.reason, 'reason'),
    affectedIds: targets.get(asString(row.id, 'id')) ?? [],
  }));

  const validationSummary = metadata.validation_summary;
  const snapshot = knowledgeSnapshotSchema.parse({
    schemaVersion: asString(metadata.schema_version, 'schema_version'),
    creators: [],
    sources,
    contentItems,
    claims,
    evidenceRelations,
    actionDemos: [],
    reviews,
    manifest: {
      version,
      createdAt: timestamp(metadata.created_at, 'created_at'),
      schemaVersion: asString(metadata.schema_version, 'schema_version'),
      publicationProfile: asString(metadata.publication_profile, 'publication_profile'),
      previousVersion: metadata.previous_version === null ? null : asString(metadata.previous_version, 'previous_version'),
      recordIds: {
        creators: [],
        sources: sources.map((record) => record.id),
        contentItems: contentItems.map((record) => record.id),
        claims: claims.map((record) => record.id),
        evidenceRelations: evidenceRelations.map((record) => record.id),
        actionDemos: [],
        reviews: reviews.map((record) => record.id),
      },
      contentFingerprints,
      validationSummary,
      snapshotFingerprint: asString(metadata.snapshot_fingerprint, 'snapshot_fingerprint'),
    },
  });
  const actualFingerprint = computeSnapshotFingerprint(snapshot);
  if (actualFingerprint !== snapshot.manifest.snapshotFingerprint) {
    throw new Error(
      `projected knowledge snapshot fingerprint does not match (expected ${snapshot.manifest.snapshotFingerprint}, actual ${actualFingerprint})`,
    );
  }
  return snapshot;
}

export function createPostgresAuthorityCoreKnowledgeStore(
  pool: SqlPool,
  options: { vectorRetriever?: VectorRetriever } = {},
): KnowledgeStore {
  return {
    mode: 'postgres-local',
    async search(input: KnowledgeSearchRequest): Promise<KnowledgeSearchResponse> {
      const snapshot = await loadActiveSnapshotFromPostgres(pool);
      const { response } = await searchKnowledgeHybrid(snapshot, input, {
        ...(options.vectorRetriever ? { vectorRetriever: options.vectorRetriever } : {}),
      });
      return response;
    },
  };
}
