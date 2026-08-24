import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  vector,
} from 'drizzle-orm/pg-core';

const stableId = (name: string) =>
  text(name).primaryKey().notNull();

const utcTimestamp = (name: string) =>
  timestamp(name, { withTimezone: true, mode: 'date' }).notNull();

export const sourceKind = pgEnum('knowledge_source_kind', [
  'official-web',
  'guideline',
  'position-stand',
  'systematic-review',
  'research',
]);

export const evidenceTier = pgEnum('knowledge_evidence_tier', ['A', 'B', 'C']);
export const sourceReviewState = pgEnum('knowledge_source_review_state', [
  'candidate',
  'admitted',
  'rejected',
  'retired',
]);
export const creatorAdmissionState = pgEnum('knowledge_creator_admission_state', [
  'candidate',
  'admitted',
  'restricted',
  'rejected',
  'retired',
]);
export const contentKind = pgEnum('knowledge_content_kind', [
  'document',
  'web-page',
  'creator-work',
]);
export const contentAvailability = pgEnum('knowledge_content_availability', [
  'available',
  'access-blocked',
  'unavailable',
]);
export const contentRisk = pgEnum('knowledge_content_risk', [
  'ordinary',
  'medical-high-risk',
]);
export const contentReviewState = pgEnum('knowledge_content_review_state', [
  'candidate',
  'reviewed',
  'published',
  'rejected',
  'retired',
]);
export const extractionMethod = pgEnum('knowledge_extraction_method', [
  'manual-entry',
  'manual-transcription',
  'permitted-excerpt',
  'metadata-only',
]);
export const claimRisk = pgEnum('knowledge_claim_risk', [
  'ordinary',
  'medical-high-risk',
]);
export const claimType = pgEnum('knowledge_claim_type', [
  'recommendation',
  'explanation',
  'technique',
  'uncertainty',
  'safety-boundary',
]);
export const evidenceStrength = pgEnum('knowledge_evidence_strength', [
  'high',
  'moderate',
  'limited',
  'insufficient',
]);
export const publicationState = pgEnum('knowledge_publication_state', [
  'candidate',
  'reviewed',
  'published',
  'rejected',
  'retired',
]);
export const reviewerDecision = pgEnum('knowledge_reviewer_decision', [
  'pending',
  'approve',
  'restrict',
  'reject',
]);
export const relationType = pgEnum('knowledge_relation_type', [
  'supports',
  'qualifies',
  'conflicts',
  'demonstrates',
]);
export const reviewAction = pgEnum('knowledge_review_action', [
  'approve',
  'restrict',
  'reject',
  'correct',
  'retire',
  'availability-check',
]);
export const snapshotPublicationProfile = pgEnum('knowledge_publication_profile', [
  'full',
  'authority-core',
]);
export const segmentParentType = pgEnum('knowledge_segment_parent_type', [
  'content-item',
  'claim',
]);

export const knowledgeSources = pgTable(
  'knowledge_sources',
  {
    id: stableId('id'),
    kind: sourceKind('kind').notNull(),
    tier: evidenceTier('tier').notNull(),
    authorsOrInstitution: text('authors_or_institution').array().notNull(),
    title: text('title').notNull(),
    originalUrl: text('original_url').notNull(),
    publicationLabel: text('publication_label'),
    language: text('language').notNull(),
    publisherDomain: text('publisher_domain').notNull(),
    retrievedAt: utcTimestamp('retrieved_at'),
    lastVerifiedAt: utcTimestamp('last_verified_at'),
    contentFingerprint: text('content_fingerprint').notNull(),
    licenseUseNote: text('license_use_note').notNull(),
    fullContentStoragePermitted: boolean('full_content_storage_permitted').notNull(),
    reviewState: sourceReviewState('review_state').notNull(),
    population: text('population').array().notNull(),
    geography: text('geography').array().notNull(),
    applicability: text('applicability').array().notNull(),
    topicTags: text('topic_tags').array().notNull(),
    createdAt: utcTimestamp('created_at'),
    updatedAt: utcTimestamp('updated_at'),
  },
  (table) => [
    check('knowledge_sources_id_format', sql`${table.id} ~ '^[a-z0-9][a-z0-9-]{0,255}$'`),
    check('knowledge_sources_https_url', sql`${table.originalUrl} ~ '^https://'`),
    check('knowledge_sources_nonempty_authors', sql`cardinality(${table.authorsOrInstitution}) > 0`),
    check('knowledge_sources_nonempty_topics', sql`cardinality(${table.topicTags}) > 0`),
    uniqueIndex('knowledge_sources_content_fingerprint_unique').on(table.contentFingerprint),
    index('knowledge_sources_review_state_idx').on(table.reviewState),
  ],
);

export const knowledgeCreators = pgTable(
  'knowledge_creators',
  {
    id: stableId('id'),
    platform: text('platform').notNull(),
    displayName: text('display_name').notNull(),
    platformUserId: text('platform_user_id').notNull(),
    canonicalProfileUrl: text('canonical_profile_url').notNull(),
    profileFingerprint: text('profile_fingerprint').notNull(),
    identityVerificationMethod: text('identity_verification_method').notNull(),
    professionalBackgroundRefs: text('professional_background_refs').array().notNull(),
    reviewedTopicScope: text('reviewed_topic_scope').array().notNull(),
    admissionState: creatorAdmissionState('admission_state').notNull(),
    restrictionReasons: text('restriction_reasons').array().notNull(),
    commercialSeparationAssessment: text('commercial_separation_assessment').notNull(),
    sampleAuditWorkIds: text('sample_audit_work_ids').array().notNull(),
    reviewer: text('reviewer').notNull(),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true, mode: 'date' }),
    nextReviewAt: timestamp('next_review_at', { withTimezone: true, mode: 'date' }),
    createdAt: utcTimestamp('created_at'),
    updatedAt: utcTimestamp('updated_at'),
  },
  (table) => [
    check('knowledge_creators_id_format', sql`${table.id} ~ '^[a-z0-9][a-z0-9-]{0,255}$'`),
    check('knowledge_creators_https_url', sql`${table.canonicalProfileUrl} ~ '^https://'`),
    uniqueIndex('knowledge_creators_platform_user_unique').on(table.platform, table.platformUserId),
    uniqueIndex('knowledge_creators_profile_fingerprint_unique').on(table.profileFingerprint),
  ],
);

export const knowledgeContentItems = pgTable(
  'knowledge_content_items',
  {
    id: stableId('id'),
    title: text('title').notNull(),
    publishedAt: timestamp('published_at', { withTimezone: true, mode: 'date' }),
    originalUrl: text('original_url').notNull(),
    availability: contentAvailability('availability').notNull(),
    excerpt: text('excerpt'),
    summaryZh: text('summary_zh').notNull(),
    contentFingerprint: text('content_fingerprint').notNull(),
    extractionMethod: extractionMethod('extraction_method').notNull(),
    commercialContent: boolean('commercial_content').notNull(),
    risk: contentRisk('risk').notNull(),
    reviewState: contentReviewState('review_state').notNull(),
    contentKind: contentKind('content_kind').notNull(),
    sourceId: text('source_id').references(() => knowledgeSources.id, { onDelete: 'restrict' }),
    creatorId: text('creator_id').references(() => knowledgeCreators.id, { onDelete: 'restrict' }),
    createdAt: utcTimestamp('created_at'),
    updatedAt: utcTimestamp('updated_at'),
  },
  (table) => [
    check('knowledge_content_items_id_format', sql`${table.id} ~ '^[a-z0-9][a-z0-9-]{0,255}$'`),
    check('knowledge_content_items_https_url', sql`${table.originalUrl} ~ '^https://'`),
    check(
      'knowledge_content_items_origin_check',
      sql`(
        (${table.contentKind} in ('document', 'web-page') and ${table.sourceId} is not null and ${table.creatorId} is null)
        or
        (${table.contentKind} = 'creator-work' and ${table.creatorId} is not null and ${table.sourceId} is null)
      )`,
    ),
    uniqueIndex('knowledge_content_items_content_fingerprint_unique').on(table.contentFingerprint),
    index('knowledge_content_items_review_state_idx').on(table.reviewState),
  ],
);

export const knowledgeClaims = pgTable(
  'knowledge_claims',
  {
    id: stableId('id'),
    statementZh: text('statement_zh').notNull(),
    statementOriginal: text('statement_original'),
    topic: text('topic').notNull(),
    population: text('population').array().notNull(),
    conditions: text('conditions').array().notNull(),
    exclusions: text('exclusions').array().notNull(),
    risk: claimRisk('risk').notNull(),
    claimType: claimType('claim_type').notNull(),
    evidenceStrength: evidenceStrength('evidence_strength').notNull(),
    publicationState: publicationState('publication_state').notNull(),
    reviewerDecision: reviewerDecision('reviewer_decision').notNull(),
    singleSourceRationale: text('single_source_rationale'),
    searchKeywords: text('search_keywords').array().notNull(),
    synonyms: text('synonyms').array().notNull(),
    relatedMovementIds: text('related_movement_ids').array().notNull(),
    createdAt: utcTimestamp('created_at'),
    updatedAt: utcTimestamp('updated_at'),
  },
  (table) => [
    check('knowledge_claims_id_format', sql`${table.id} ~ '^[a-z0-9][a-z0-9-]{0,255}$'`),
    check('knowledge_claims_nonempty_population', sql`cardinality(${table.population}) > 0`),
    check('knowledge_claims_nonempty_keywords', sql`cardinality(${table.searchKeywords}) > 0`),
    check(
      'knowledge_claims_published_safety',
      sql`(${table.publicationState} <> 'published') or (${table.risk} = 'ordinary' and ${table.evidenceStrength} <> 'insufficient' and ${table.reviewerDecision} in ('approve', 'restrict'))`,
    ),
    index('knowledge_claims_topic_state_idx').on(table.topic, table.publicationState),
  ],
);

export const knowledgeEvidenceRelations = pgTable(
  'knowledge_evidence_relations',
  {
    id: stableId('id'),
    claimId: text('claim_id').notNull().references(() => knowledgeClaims.id, { onDelete: 'restrict' }),
    contentItemId: text('content_item_id').notNull().references(() => knowledgeContentItems.id, { onDelete: 'restrict' }),
    relation: relationType('relation').notNull(),
    supportedScope: text('supported_scope').notNull(),
    evidenceExcerpt: text('evidence_excerpt').notNull(),
    reviewerNote: text('reviewer_note').notNull(),
    evidenceTier: evidenceTier('evidence_tier').notNull(),
    verifiedAt: utcTimestamp('verified_at'),
    createdAt: utcTimestamp('created_at'),
  },
  (table) => [
    check('knowledge_evidence_relations_id_format', sql`${table.id} ~ '^[a-z0-9][a-z0-9-]{0,255}$'`),
    uniqueIndex('knowledge_evidence_relations_unique').on(table.claimId, table.contentItemId, table.relation),
    index('knowledge_evidence_relations_claim_idx').on(table.claimId),
  ],
);

export const knowledgeReviews = pgTable(
  'knowledge_reviews',
  {
    id: stableId('id'),
    actor: text('actor').notNull(),
    action: reviewAction('action').notNull(),
    occurredAt: utcTimestamp('occurred_at'),
    occurredAtOriginal: text('occurred_at_original'),
    reason: text('reason').notNull(),
    createdAt: utcTimestamp('created_at'),
  },
  (table) => [check('knowledge_reviews_id_format', sql`${table.id} ~ '^[a-z0-9][a-z0-9-]{0,255}$'`)],
);

export const knowledgeReviewTargets = pgTable(
  'knowledge_review_targets',
  {
    reviewId: text('review_id').notNull().references(() => knowledgeReviews.id, { onDelete: 'restrict' }),
    recordType: text('record_type').notNull(),
    recordId: text('record_id').notNull(),
    ordinal: integer('ordinal').notNull().default(0),
  },
  (table) => [
    primaryKey({ columns: [table.reviewId, table.recordType, table.recordId] }),
    index('knowledge_review_targets_record_idx').on(table.recordType, table.recordId),
  ],
);

export const knowledgeSnapshots = pgTable(
  'knowledge_snapshots',
  {
    version: text('version').primaryKey(),
    createdAt: utcTimestamp('created_at'),
    schemaVersion: text('schema_version').notNull(),
    publicationProfile: snapshotPublicationProfile('publication_profile').notNull(),
    previousVersion: text('previous_version'),
    validationSummary: jsonb('validation_summary').$type<Record<string, unknown>>().notNull(),
    snapshotFingerprint: text('snapshot_fingerprint').notNull(),
  },
  (table) => [
    check('knowledge_snapshots_version_format', sql`${table.version} ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}[.][0-9]+$'`),
    uniqueIndex('knowledge_snapshots_fingerprint_unique').on(table.snapshotFingerprint),
    foreignKey({ columns: [table.previousVersion], foreignColumns: [table.version] }),
  ],
);

export const knowledgeSnapshotRecords = pgTable(
  'knowledge_snapshot_records',
  {
    snapshotVersion: text('snapshot_version').notNull().references(() => knowledgeSnapshots.version, { onDelete: 'restrict' }),
    recordType: text('record_type').notNull(),
    recordId: text('record_id').notNull(),
    ordinal: integer('ordinal').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.snapshotVersion, table.recordType, table.recordId] }),
    uniqueIndex('knowledge_snapshot_records_ordinal_unique').on(table.snapshotVersion, table.recordType, table.ordinal),
    uniqueIndex('knowledge_snapshot_records_global_record_unique').on(table.snapshotVersion, table.recordId),
  ],
);

export const knowledgeSnapshotFingerprints = pgTable(
  'knowledge_snapshot_fingerprints',
  {
    snapshotVersion: text('snapshot_version').notNull().references(() => knowledgeSnapshots.version, { onDelete: 'restrict' }),
    recordType: text('record_type').notNull(),
    recordId: text('record_id').notNull(),
    fingerprint: text('fingerprint').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.snapshotVersion, table.recordType, table.recordId] }),
    uniqueIndex('knowledge_snapshot_fingerprints_global_record_unique').on(table.snapshotVersion, table.recordId),
  ],
);

export const knowledgeActivePointer = pgTable(
  'knowledge_active_pointer',
  {
    singletonId: smallint('singleton_id').primaryKey().default(1),
    snapshotVersion: text('snapshot_version').notNull().references(() => knowledgeSnapshots.version, { onDelete: 'restrict' }),
    updatedAt: utcTimestamp('updated_at'),
  },
  (table) => [check('knowledge_active_pointer_singleton_check', sql`${table.singletonId} = 1`)],
);

export const knowledgeSegments = pgTable(
  'knowledge_segments',
  {
    id: stableId('id'),
    parentType: segmentParentType('parent_type').notNull(),
    parentId: text('parent_id').notNull(),
    snapshotVersion: text('snapshot_version').notNull().references(() => knowledgeSnapshots.version, { onDelete: 'restrict' }),
    locale: text('locale').notNull(),
    ordinal: integer('ordinal').notNull(),
    text: text('text').notNull(),
    sourceFingerprint: text('source_fingerprint').notNull(),
    segmenterVersion: text('segmenter_version').notNull(),
    createdAt: utcTimestamp('created_at'),
  },
  (table) => [
    check('knowledge_segments_id_format', sql`${table.id} ~ '^[a-z0-9][a-z0-9-]{0,255}$'`),
    uniqueIndex('knowledge_segments_position_unique').on(
      table.snapshotVersion,
      table.parentType,
      table.parentId,
      table.ordinal,
      table.segmenterVersion,
    ),
    index('knowledge_segments_parent_idx').on(table.parentType, table.parentId, table.snapshotVersion),
  ],
);

export const knowledgeEmbeddings = pgTable(
  'knowledge_embeddings',
  {
    id: stableId('id'),
    segmentId: text('segment_id')
      .notNull()
      .references(() => knowledgeSegments.id, { onDelete: 'restrict' }),
    provider: text('provider').notNull(),
    modelId: text('model_id').notNull(),
    modelVersion: text('model_version').notNull(),
    dimensions: smallint('dimensions').notNull(),
    distanceMetric: text('distance_metric').notNull(),
    generatedAt: utcTimestamp('generated_at'),
    embedding: vector('embedding', { dimensions: 1536 }).notNull(),
    embeddingFingerprint: text('embedding_fingerprint').notNull(),
  },
  (table) => [
    check('knowledge_embeddings_id_format', sql`${table.id} ~ '^[a-z0-9][a-z0-9-]{0,255}$'`),
    check('knowledge_embeddings_dimensions_check', sql`${table.dimensions} = 1536`),
    check('knowledge_embeddings_distance_metric_check', sql`${table.distanceMetric} = 'cosine'`),
    uniqueIndex('knowledge_embeddings_fingerprint_unique').on(table.embeddingFingerprint),
    uniqueIndex('knowledge_embeddings_segment_model_unique').on(
      table.segmentId,
      table.provider,
      table.modelId,
      table.modelVersion,
    ),
    index('knowledge_embeddings_hnsw_cosine_idx')
      .using('hnsw', table.embedding.op('vector_cosine_ops'))
      .with({ m: 16, ef_construction: 200 }),
    index('knowledge_embeddings_segment_idx').on(table.segmentId),
  ],
);

const authTimestamp = (name: string) =>
  timestamp(name, { withTimezone: true, mode: 'date' }).notNull().defaultNow();

/** Better Auth default PostgreSQL model names (physical columns use snake_case). */
export const authUsers = pgTable(
  'user',
  {
    id: stableId('id'),
    name: text('name').notNull(),
    email: text('email').notNull(),
    emailVerified: boolean('email_verified').notNull().default(false),
    image: text('image'),
    createdAt: authTimestamp('created_at'),
    updatedAt: authTimestamp('updated_at'),
  },
  (table) => [
    check('user_email_nonempty', sql`length(trim(${table.email})) > 3`),
    uniqueIndex('user_email_unique').on(table.email),
  ],
);

export const authSessions = pgTable(
  'session',
  {
    id: stableId('id'),
    expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'date' }).notNull(),
    token: text('token').notNull(),
    createdAt: authTimestamp('created_at'),
    updatedAt: authTimestamp('updated_at'),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('user_id')
      .notNull()
      .references(() => authUsers.id, { onDelete: 'cascade' }),
  },
  (table) => [
    uniqueIndex('session_token_unique').on(table.token),
    index('session_user_id_idx').on(table.userId),
  ],
);

export const authAccounts = pgTable(
  'account',
  {
    id: stableId('id'),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => authUsers.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true, mode: 'date' }),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { withTimezone: true, mode: 'date' }),
    scope: text('scope'),
    password: text('password'),
    createdAt: authTimestamp('created_at'),
    updatedAt: authTimestamp('updated_at'),
  },
  (table) => [
    uniqueIndex('account_provider_account_unique').on(table.providerId, table.accountId),
    index('account_user_id_idx').on(table.userId),
  ],
);

export const authVerifications = pgTable(
  'verification',
  {
    id: stableId('id'),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'date' }).notNull(),
    createdAt: authTimestamp('created_at'),
    updatedAt: authTimestamp('updated_at'),
  },
  (table) => [
    uniqueIndex('verification_identifier_value_unique').on(table.identifier, table.value),
    index('verification_expires_at_idx').on(table.expiresAt),
  ],
);

export const authAllowlist = pgTable(
  'auth_allowlist',
  {
    id: stableId('id'),
    normalizedIdentifier: text('normalized_identifier').notNull(),
    channel: text('channel').notNull(),
    status: text('status').notNull().default('active'),
    addedBy: text('added_by').notNull(),
    createdAt: authTimestamp('created_at'),
    updatedAt: authTimestamp('updated_at'),
  },
  (table) => [
    check('auth_allowlist_channel_check', sql`${table.channel} in ('email', 'phone')`),
    check('auth_allowlist_status_check', sql`${table.status} in ('active', 'revoked')`),
    check('auth_allowlist_identifier_nonempty', sql`length(trim(${table.normalizedIdentifier})) > 0`),
    uniqueIndex('auth_allowlist_identifier_unique').on(table.normalizedIdentifier),
  ],
);

export const authQuotaBuckets = pgTable(
  'auth_quota_buckets',
  {
    bucketId: stableId('bucket_id'),
    identity: text('identity').notNull(),
    quotaLimit: integer('quota_limit').notNull(),
    used: integer('used').notNull().default(0),
    resetAt: timestamp('reset_at', { withTimezone: true, mode: 'date' }).notNull(),
    updatedAt: authTimestamp('updated_at'),
  },
  (table) => [
    check('auth_quota_identity_check', sql`${table.identity} in ('guest', 'account')`),
    check('auth_quota_limit_positive', sql`${table.quotaLimit} > 0`),
    check(
      'auth_quota_used_range',
      sql`${table.used} >= 0 AND ${table.used} <= ${table.quotaLimit}`,
    ),
    check('auth_quota_window_order', sql`${table.resetAt} > ${table.updatedAt}`),
  ],
);

export const authQuotaIdempotencyKeys = pgTable(
  'auth_quota_idempotency_keys',
  {
    bucketId: text('bucket_id')
      .notNull()
      .references(() => authQuotaBuckets.bucketId, { onDelete: 'cascade' }),
    idempotencyKey: text('idempotency_key').notNull(),
  },
  (table) => [
    primaryKey({
      name: 'auth_quota_idempotency_keys_pk',
      columns: [table.bucketId, table.idempotencyKey],
    }),
    check(
      'auth_quota_idempotency_key_nonempty',
      sql`length(trim(${table.idempotencyKey})) > 0`,
    ),
  ],
);

export const historyConversations = pgTable(
  'history_conversations',
  {
    conversationId: stableId('conversation_id'),
    accountId: text('account_id')
      .notNull()
      .references(() => authUsers.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    status: text('status').notNull(),
    createdAt: utcTimestamp('created_at'),
    updatedAt: utcTimestamp('updated_at'),
    deletedAt: timestamp('deleted_at', { withTimezone: true, mode: 'date' }),
  },
  (table) => [
    check('history_conversations_title_check', sql`length(trim(${table.title})) between 1 and 200`),
    check('history_conversations_status_check', sql`${table.status} in ('active', 'deleted')`),
    check('history_conversations_updated_order', sql`${table.updatedAt} >= ${table.createdAt}`),
    check(
      'history_conversations_deleted_state',
      sql`(${table.status} = 'active' and ${table.deletedAt} is null) or (${table.status} = 'deleted' and ${table.deletedAt} = ${table.updatedAt})`,
    ),
    uniqueIndex('history_conversations_account_unique').on(table.conversationId, table.accountId),
    index('history_conversations_account_updated_idx').on(table.accountId, table.updatedAt),
  ],
);

export const historyTurns = pgTable(
  'history_turns',
  {
    conversationId: text('conversation_id')
      .notNull()
      .references(() => historyConversations.conversationId, { onDelete: 'cascade' }),
    turnId: text('turn_id').notNull(),
    ordinal: integer('ordinal').notNull(),
    question: text('question').notNull(),
    answer: text('answer').notNull(),
    citations: jsonb('citations').$type<unknown[]>().notNull(),
    outcome: text('outcome').notNull(),
    metadata: jsonb('metadata').$type<Record<string, unknown> | null>(),
    selectedAnswerVersionId: text('selected_answer_version_id').notNull(),
    createdAt: utcTimestamp('created_at'),
  },
  (table) => [
    primaryKey({ name: 'history_turns_pk', columns: [table.conversationId, table.turnId] }),
    uniqueIndex('history_turns_conversation_ordinal_unique').on(table.conversationId, table.ordinal),
    check('history_turns_id_format', sql`${table.turnId} ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$'`),
    check('history_turns_ordinal_check', sql`${table.ordinal} between 0 and 99`),
    check('history_turns_question_length', sql`length(trim(${table.question})) between 1 and 2000`),
    check('history_turns_answer_length', sql`length(trim(${table.answer})) between 1 and 12000`),
    check('history_turns_citations_array', sql`jsonb_typeof(${table.citations}) = 'array'`),
    check(
      'history_turns_outcome_check',
      sql`${table.outcome} in ('answered', 'model-supplement', 'medical-safety-boundary', 'insufficient-evidence')`,
    ),
    index('history_turns_conversation_ordinal_idx').on(table.conversationId, table.ordinal),
  ],
);

export const historyAnswerVersions = pgTable(
  'history_answer_versions',
  {
    conversationId: text('conversation_id').notNull(),
    turnId: text('turn_id').notNull(),
    answerVersionId: text('answer_version_id').notNull(),
    ordinal: integer('ordinal').notNull(),
    answer: text('answer').notNull(),
    citations: jsonb('citations').$type<unknown[]>().notNull(),
    outcome: text('outcome').notNull(),
    metadata: jsonb('metadata').$type<Record<string, unknown> | null>(),
    createdAt: utcTimestamp('created_at'),
  },
  (table) => [
    primaryKey({
      name: 'history_answer_versions_pk',
      columns: [table.conversationId, table.turnId, table.answerVersionId],
    }),
    uniqueIndex('history_answer_versions_ordinal_unique').on(
      table.conversationId,
      table.turnId,
      table.ordinal,
    ),
    check('history_answer_versions_id_format', sql`${table.answerVersionId} ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$'`),
    check('history_answer_versions_ordinal_check', sql`${table.ordinal} between 0 and 9`),
    check('history_answer_versions_answer_length', sql`length(trim(${table.answer})) between 1 and 12000`),
    check('history_answer_versions_citations_array', sql`jsonb_typeof(${table.citations}) = 'array'`),
    check(
      'history_answer_versions_outcome_check',
      sql`${table.outcome} in ('answered', 'model-supplement', 'medical-safety-boundary', 'insufficient-evidence')`,
    ),
    foreignKey({
      name: 'history_answer_versions_turn_fk',
      columns: [table.conversationId, table.turnId],
      foreignColumns: [historyTurns.conversationId, historyTurns.turnId],
    }).onDelete('cascade'),
    index('history_answer_versions_turn_ordinal_idx').on(
      table.conversationId,
      table.turnId,
      table.ordinal,
    ),
  ],
);

export const historyAnswerVersionReservations = pgTable(
  'history_answer_version_reservations',
  {
    conversationId: text('conversation_id').notNull(),
    turnId: text('turn_id').notNull(),
    clientRequestId: text('client_request_id').notNull(),
    accountId: text('account_id')
      .notNull()
      .references(() => authUsers.id, { onDelete: 'cascade' }),
    reservedAt: utcTimestamp('reserved_at'),
    expiresAt: utcTimestamp('expires_at'),
  },
  (table) => [
    primaryKey({
      name: 'history_answer_version_reservations_pk',
      columns: [table.conversationId, table.turnId, table.clientRequestId],
    }),
    check('history_answer_version_reservations_request_id_format', sql`${table.clientRequestId} ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$'`),
    check('history_answer_version_reservations_expiry_order', sql`${table.expiresAt} > ${table.reservedAt}`),
    foreignKey({
      name: 'history_answer_version_reservations_turn_fk',
      columns: [table.conversationId, table.turnId],
      foreignColumns: [historyTurns.conversationId, historyTurns.turnId],
    }).onDelete('cascade'),
    foreignKey({
      name: 'history_answer_version_reservations_conversation_account_fk',
      columns: [table.conversationId, table.accountId],
      foreignColumns: [historyConversations.conversationId, historyConversations.accountId],
    }).onDelete('cascade'),
    index('history_answer_version_reservations_expiry_idx').on(
      table.conversationId,
      table.turnId,
      table.expiresAt,
    ),
  ],
);

export const feedbackSubmissions = pgTable(
  'feedback_submissions',
  {
    feedbackId: stableId('feedback_id'),
    accountId: text('account_id')
      .notNull()
      .references(() => authUsers.id, { onDelete: 'cascade' }),
    answerId: text('answer_id').notNull(),
    conversationId: text('conversation_id'),
    question: text('question').notNull(),
    answer: text('answer').notNull(),
    vote: text('vote').notNull(),
    reasons: jsonb('reasons').$type<string[]>().notNull(),
    note: text('note').notNull(),
    sources: jsonb('sources').$type<unknown[]>().notNull(),
    modelVersion: text('model_version').notNull(),
    knowledgeVersion: text('knowledge_version').notNull(),
    purposeAcknowledged: boolean('purpose_acknowledged').notNull(),
    submittedAt: utcTimestamp('submitted_at'),
    createdAt: authTimestamp('created_at'),
  },
  (table) => [
    check('feedback_submissions_vote_check', sql`${table.vote} in ('up', 'down')`),
    check('feedback_submissions_question_length', sql`length(trim(${table.question})) between 1 and 2000`),
    check('feedback_submissions_answer_length', sql`length(trim(${table.answer})) between 1 and 12000`),
    check('feedback_submissions_reasons_array', sql`jsonb_typeof(${table.reasons}) = 'array'`),
    check('feedback_submissions_sources_array', sql`jsonb_typeof(${table.sources}) = 'array'`),
    check('feedback_submissions_purpose_check', sql`${table.purposeAcknowledged} = true`),
    check('feedback_submissions_knowledge_version_check', sql`${table.knowledgeVersion} ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}[.][0-9]+$'`),
    index('feedback_submissions_account_created_idx').on(table.accountId, table.createdAt),
  ],
);

export const feedbackAudits = pgTable(
  'feedback_audits',
  {
    auditId: stableId('audit_id'),
    feedbackId: text('feedback_id')
      .notNull()
      .references(() => feedbackSubmissions.feedbackId, { onDelete: 'cascade' }),
    accountId: text('account_id')
      .notNull()
      .references(() => authUsers.id, { onDelete: 'cascade' }),
    action: text('action').notNull(),
    occurredAt: utcTimestamp('occurred_at'),
  },
  (table) => [
    check('feedback_audits_action_check', sql`${table.action} = 'submitted'`),
    uniqueIndex('feedback_audits_feedback_unique').on(table.feedbackId),
    index('feedback_audits_account_occurred_idx').on(table.accountId, table.occurredAt),
  ],
);
