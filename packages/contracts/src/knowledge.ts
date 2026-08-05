import { z } from 'zod';

const idSchema = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const isoTimestampSchema = z.iso.datetime({ offset: true });
const fingerprintSchema = z.string().regex(/^sha256:[a-f0-9]{64}$/);
const nonEmptyTextSchema = z.string().trim().min(1);
const nonEmptyTextsSchema = z.array(nonEmptyTextSchema);

const creatorBaseShape = {
  id: idSchema,
  platform: z.literal('douyin'),
  displayedName: nonEmptyTextSchema,
  displayedPlatformId: nonEmptyTextSchema,
  professionalReferences: z.array(z.url()),
  reviewedTopicScopes: nonEmptyTextsSchema,
  restrictionReasons: nonEmptyTextsSchema,
  commercialSeparation: z.enum(['unknown', 'clear', 'ambiguous']),
  sampleAuditWorkIds: z.array(idSchema),
};

const reviewedCreatorShape = {
  canonicalProfileUrl: z.url(),
  profileFingerprint: fingerprintSchema,
  identityVerificationMethod: nonEmptyTextSchema,
  reviewer: nonEmptyTextSchema,
  reviewedAt: isoTimestampSchema,
  nextReviewAt: isoTimestampSchema,
};

export const creatorRecordSchema = z.discriminatedUnion('admissionState', [
  z
    .object({
      ...creatorBaseShape,
      admissionState: z.literal('candidate'),
    })
    .strict(),
  z
    .object({
      ...creatorBaseShape,
      ...reviewedCreatorShape,
      admissionState: z.literal('admitted'),
    })
    .strict(),
  z
    .object({
      ...creatorBaseShape,
      ...reviewedCreatorShape,
      admissionState: z.literal('restricted'),
    })
    .strict(),
  z
    .object({
      ...creatorBaseShape,
      admissionState: z.literal('rejected'),
    })
    .strict(),
  z
    .object({
      ...creatorBaseShape,
      admissionState: z.literal('retired'),
    })
    .strict(),
]);

export const sourceRecordSchema = z
  .object({
    id: idSchema,
    kind: z.enum([
      'official-web',
      'guideline',
      'position-stand',
      'systematic-review',
      'research',
    ]),
    tier: z.enum(['A', 'B']),
    authorsOrInstitution: nonEmptyTextsSchema.min(1),
    title: nonEmptyTextSchema,
    originalUrl: z.url(),
    publicationLabel: nonEmptyTextSchema.optional(),
    language: z.enum(['zh-CN', 'en']),
    publisherDomain: nonEmptyTextSchema,
    retrievedAt: isoTimestampSchema,
    contentFingerprint: fingerprintSchema,
    lastVerifiedAt: isoTimestampSchema,
    licenseUseNote: nonEmptyTextSchema,
    fullContentStoragePermitted: z.boolean(),
    reviewState: z.enum(['candidate', 'admitted', 'rejected', 'retired']),
    population: nonEmptyTextsSchema,
    geography: nonEmptyTextsSchema,
    applicability: nonEmptyTextsSchema,
    topicTags: z.array(idSchema).min(1),
  })
  .strict();

const contentOriginSchema = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('source'),
      sourceId: idSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal('creator'),
      creatorId: idSchema,
    })
    .strict(),
]);

export const contentItemSchema = z
  .object({
    id: idSchema,
    origin: contentOriginSchema,
    contentKind: z.enum(['document', 'web-page', 'creator-work']),
    title: nonEmptyTextSchema,
    publishedAt: isoTimestampSchema.optional(),
    originalUrl: z.url(),
    availability: z.enum([
      'available',
      'access-blocked',
      'unavailable',
      'unknown',
    ]),
    excerpt: nonEmptyTextSchema.optional(),
    summaryZh: nonEmptyTextSchema,
    contentFingerprint: fingerprintSchema,
    extractionMethod: z.enum([
      'publisher-metadata',
      'public-caption',
      'manual-transcription',
      'project-summary',
    ]),
    commercialContent: z.boolean(),
    risk: z.enum(['ordinary', 'medical-high-risk']),
    reviewState: z.enum([
      'candidate',
      'reviewed',
      'published',
      'rejected',
      'retired',
    ]),
  })
  .strict();

export const knowledgeClaimSchema = z
  .object({
    id: idSchema,
    statementZh: nonEmptyTextSchema,
    statementOriginal: nonEmptyTextSchema.optional(),
    topic: idSchema,
    population: nonEmptyTextsSchema.min(1),
    conditions: nonEmptyTextsSchema,
    exclusions: nonEmptyTextsSchema,
    risk: z.enum(['ordinary', 'medical-high-risk']),
    claimType: z.enum([
      'recommendation',
      'explanation',
      'technique',
      'uncertainty',
      'safety-boundary',
    ]),
    evidenceStrength: z.enum([
      'high',
      'moderate',
      'limited',
      'insufficient',
    ]),
    publicationState: z.enum([
      'candidate',
      'reviewed',
      'published',
      'rejected',
      'retired',
    ]),
    reviewerDecision: z.enum(['pending', 'approve', 'restrict', 'reject']),
    singleSourceRationale: nonEmptyTextSchema.optional(),
    searchKeywords: nonEmptyTextsSchema.min(1),
    synonyms: nonEmptyTextsSchema,
    relatedMovementIds: z.array(idSchema),
  })
  .strict();

export const evidenceRelationSchema = z
  .object({
    claimId: idSchema,
    contentItemId: idSchema,
    relation: z.enum(['supports', 'qualifies', 'conflicts', 'demonstrates']),
    supportedScope: nonEmptyTextSchema,
    evidenceExcerpt: nonEmptyTextSchema,
    reviewerNote: nonEmptyTextSchema,
    evidenceTier: z.enum(['A', 'B', 'C']),
    verifiedAt: isoTimestampSchema,
  })
  .strict();

export const actionDemoSchema = z
  .object({
    id: idSchema,
    movementId: idSchema,
    creatorWorkId: idSchema,
    creatorId: idSchema,
    visibleTitle: nonEmptyTextSchema,
    purpose: nonEmptyTextSchema,
    targetArea: nonEmptyTextSchema,
    stepSummary: nonEmptyTextsSchema.min(1),
    verifiedTechniquePoints: nonEmptyTextsSchema.min(1),
    commonErrors: nonEmptyTextsSchema,
    safetyNotes: nonEmptyTextsSchema.min(1),
    playbackMode: z.enum([
      'official-embed',
      'external-original',
      'unavailable',
    ]),
    officialEmbedReference: nonEmptyTextSchema.optional(),
    originalUrl: z.url(),
    availability: z.enum(['available', 'unavailable']),
    lastCheckedAt: isoTimestampSchema,
    publicationState: z.enum([
      'candidate',
      'reviewed',
      'published',
      'rejected',
      'retired',
    ]),
  })
  .strict();

export const reviewRecordSchema = z
  .object({
    id: idSchema,
    actor: nonEmptyTextSchema,
    action: z.enum([
      'approve',
      'restrict',
      'reject',
      'correct',
      'retire',
      'availability-check',
    ]),
    occurredAt: isoTimestampSchema,
    reason: nonEmptyTextSchema,
    affectedIds: z.array(idSchema).min(1),
  })
  .strict();

export const candidateBundleSchema = z
  .object({
    schemaVersion: z.literal('1'),
    creators: z.array(creatorRecordSchema),
    sources: z.array(sourceRecordSchema),
    contentItems: z.array(contentItemSchema),
    claims: z.array(knowledgeClaimSchema),
    evidenceRelations: z.array(evidenceRelationSchema),
    actionDemos: z.array(actionDemoSchema),
    reviews: z.array(reviewRecordSchema),
  })
  .strict();

export const snapshotManifestSchema = z
  .object({
    version: z.string().regex(/^\d{4}-\d{2}-\d{2}\.\d+$/),
    createdAt: isoTimestampSchema,
    schemaVersion: z.literal('1'),
    previousVersion: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}\.\d+$/)
      .nullable(),
    recordIds: z
      .object({
        creators: z.array(idSchema),
        sources: z.array(idSchema),
        contentItems: z.array(idSchema),
        claims: z.array(idSchema),
        actionDemos: z.array(idSchema),
      })
      .strict(),
    contentFingerprints: z.record(idSchema, fingerprintSchema),
    snapshotFingerprint: fingerprintSchema,
  })
  .strict();

export const knowledgeSnapshotSchema = candidateBundleSchema
  .extend({
    manifest: snapshotManifestSchema,
  })
  .strict();

export const knowledgeSearchRequestSchema = z
  .object({
    query: z.string().trim().min(1).max(200),
    topic: idSchema.optional(),
    movement: idSchema.optional(),
    population: idSchema.optional(),
    limit: z.number().int().min(1).max(20).default(8),
  })
  .strict();

const queryInterpretationSchema = z
  .object({
    normalizedTerms: nonEmptyTextsSchema,
    topics: z.array(idSchema),
    movements: z.array(idSchema),
  })
  .strict();

const knowledgeSearchResultSchema = z
  .object({
    claim: knowledgeClaimSchema,
    score: z.number().nonnegative(),
    sources: z.array(sourceRecordSchema),
    relations: z.array(evidenceRelationSchema),
    creatorViewpoints: z.array(contentItemSchema),
    actionDemos: z.array(actionDemoSchema),
  })
  .strict();

export const knowledgeSearchResponseSchema = z.discriminatedUnion('outcome', [
  z
    .object({
      outcome: z.literal('matched'),
      snapshotVersion: nonEmptyTextSchema,
      query: nonEmptyTextSchema,
      interpretation: queryInterpretationSchema,
      results: z.array(knowledgeSearchResultSchema).min(1),
    })
    .strict(),
  z
    .object({
      outcome: z.literal('insufficient-evidence'),
      snapshotVersion: nonEmptyTextSchema,
      query: nonEmptyTextSchema,
      interpretation: queryInterpretationSchema,
      message: nonEmptyTextSchema,
    })
    .strict(),
  z
    .object({
      outcome: z.literal('medical-safety-boundary'),
      snapshotVersion: nonEmptyTextSchema,
      query: nonEmptyTextSchema,
      interpretation: queryInterpretationSchema,
      message: nonEmptyTextSchema,
    })
    .strict(),
]);

export const knowledgeSearchErrorSchema = z
  .object({
    error: z.enum([
      'INVALID_REQUEST',
      'KNOWLEDGE_NOT_PUBLISHED',
      'KNOWLEDGE_SNAPSHOT_INVALID',
    ]),
    message: nonEmptyTextSchema,
  })
  .strict();

export type CreatorRecord = z.infer<typeof creatorRecordSchema>;
export type SourceRecord = z.infer<typeof sourceRecordSchema>;
export type ContentItem = z.infer<typeof contentItemSchema>;
export type KnowledgeClaim = z.infer<typeof knowledgeClaimSchema>;
export type EvidenceRelation = z.infer<typeof evidenceRelationSchema>;
export type ActionDemo = z.infer<typeof actionDemoSchema>;
export type ReviewRecord = z.infer<typeof reviewRecordSchema>;
export type CandidateBundle = z.infer<typeof candidateBundleSchema>;
export type SnapshotManifest = z.infer<typeof snapshotManifestSchema>;
export type KnowledgeSnapshot = z.infer<typeof knowledgeSnapshotSchema>;
export type KnowledgeSearchRequest = z.infer<
  typeof knowledgeSearchRequestSchema
>;
export type KnowledgeSearchResponse = z.infer<
  typeof knowledgeSearchResponseSchema
>;
export type KnowledgeSearchError = z.infer<typeof knowledgeSearchErrorSchema>;
