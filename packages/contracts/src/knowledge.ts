import { z } from 'zod';

const idSchema = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const isoTimestampSchema = z.iso.datetime({ offset: true });
const fingerprintSchema = z.string().regex(/^sha256:[a-f0-9]{64}$/);
const snapshotVersionSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}\.\d+$/);
const publicationProfileSchema = z.enum(['full', 'authority-core']);
export { publicationProfileSchema };
const nonEmptyTextSchema = z.string().trim().min(1);
const nonEmptyTextsSchema = z.array(nonEmptyTextSchema);
const httpUrlSchema = z.url().refine(
  (value) => {
    try {
      const protocol = new URL(value).protocol;
      return protocol === 'http:' || protocol === 'https:';
    } catch {
      return false;
    }
  },
  { message: 'URL must use the http or https protocol' },
);
const uniqueAuditWorkIdsSchema = z
  .array(idSchema)
  .min(10)
  .refine((ids) => new Set(ids).size === ids.length, {
    message: 'sample audit work ids must be unique',
  });

const creatorBaseShape = {
  id: idSchema,
  platform: z.literal('douyin'),
  displayedName: nonEmptyTextSchema,
  displayedPlatformId: nonEmptyTextSchema,
  professionalReferences: z.array(httpUrlSchema),
  reviewedTopicScopes: nonEmptyTextsSchema,
  restrictionReasons: nonEmptyTextsSchema,
  commercialSeparation: z.enum(['unknown', 'clear', 'ambiguous']),
  sampleAuditWorkIds: z.array(idSchema),
};

const reviewedCreatorShape = {
  canonicalProfileUrl: httpUrlSchema,
  profileFingerprint: fingerprintSchema,
  identityVerificationMethod: nonEmptyTextSchema,
  professionalReferences: z.array(httpUrlSchema).min(1),
  reviewedTopicScopes: nonEmptyTextsSchema.min(1),
  commercialSeparation: z.literal('clear'),
  sampleAuditWorkIds: uniqueAuditWorkIdsSchema,
  reviewer: nonEmptyTextSchema,
  reviewedAt: isoTimestampSchema,
  nextReviewAt: isoTimestampSchema,
};

const candidateCreatorSchema = z
  .object({
    ...creatorBaseShape,
    admissionState: z.literal('candidate'),
  })
  .strict();

const admittedCreatorSchema = z
  .object({
    ...creatorBaseShape,
    ...reviewedCreatorShape,
    admissionState: z.literal('admitted'),
  })
  .strict();

const restrictedCreatorSchema = z
  .object({
    ...creatorBaseShape,
    ...reviewedCreatorShape,
    admissionState: z.literal('restricted'),
    restrictionReasons: nonEmptyTextsSchema.min(1),
  })
  .strict();

const rejectedCreatorSchema = z
  .object({
    ...creatorBaseShape,
    admissionState: z.literal('rejected'),
  })
  .strict();

const retiredCreatorSchema = z
  .object({
    ...creatorBaseShape,
    admissionState: z.literal('retired'),
  })
  .strict();

export const creatorRecordSchema = z.discriminatedUnion('admissionState', [
  candidateCreatorSchema,
  admittedCreatorSchema,
  restrictedCreatorSchema,
  rejectedCreatorSchema,
  retiredCreatorSchema,
]);

export const creatorShareLinkSchema = z
  .object({
    creatorId: idSchema,
    publicShareUrl: httpUrlSchema,
    providedAt: isoTimestampSchema,
    providedBy: nonEmptyTextSchema,
  })
  .strict();

export const creatorShareLinksSchema = z.array(creatorShareLinkSchema);

export const publishedCreatorRecordSchema = z.discriminatedUnion(
  'admissionState',
  [admittedCreatorSchema, restrictedCreatorSchema],
);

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
    originalUrl: httpUrlSchema,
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

export const publishedSourceRecordSchema = sourceRecordSchema
  .extend({
    reviewState: z.literal('admitted'),
  })
  .strict();

const sourceOriginSchema = z
  .object({
    kind: z.literal('source'),
    sourceId: idSchema,
  })
  .strict();

const creatorOriginSchema = z
  .object({
    kind: z.literal('creator'),
    creatorId: idSchema,
  })
  .strict();

const contentBaseShape = {
  id: idSchema,
  title: nonEmptyTextSchema,
  publishedAt: isoTimestampSchema.optional(),
  originalUrl: httpUrlSchema,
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
};

const sourceContentItemSchema = z
  .object({
    ...contentBaseShape,
    origin: sourceOriginSchema,
    contentKind: z.enum(['document', 'web-page']),
  })
  .strict();

const creatorContentItemSchema = z
  .object({
    ...contentBaseShape,
    origin: creatorOriginSchema,
    contentKind: z.literal('creator-work'),
  })
  .strict();

export const contentItemSchema = z.union([
  sourceContentItemSchema,
  creatorContentItemSchema,
]);

const publishedContentShape = {
  ...contentBaseShape,
  availability: z.literal('available'),
  commercialContent: z.literal(false),
  risk: z.literal('ordinary'),
  reviewState: z.literal('published'),
};

const publishedSourceContentItemSchema = z
  .object({
    ...publishedContentShape,
    origin: sourceOriginSchema,
    contentKind: z.enum(['document', 'web-page']),
  })
  .strict();

const publishedCreatorContentItemSchema = z
  .object({
    ...publishedContentShape,
    origin: creatorOriginSchema,
    contentKind: z.literal('creator-work'),
  })
  .strict();

export const publishedContentItemSchema = z.union([
  publishedSourceContentItemSchema,
  publishedCreatorContentItemSchema,
]);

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

export const publishedKnowledgeClaimSchema = knowledgeClaimSchema
  .extend({
    risk: z.literal('ordinary'),
    evidenceStrength: z.enum(['high', 'moderate', 'limited']),
    publicationState: z.literal('published'),
    reviewerDecision: z.enum(['approve', 'restrict']),
  })
  .strict();

export const evidenceRelationSchema = z
  .object({
    id: idSchema,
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

const actionDemoBaseShape = {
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
  originalUrl: httpUrlSchema,
  lastCheckedAt: isoTimestampSchema,
  publicationState: z.enum([
    'candidate',
    'reviewed',
    'published',
    'rejected',
    'retired',
  ]),
};

export const actionDemoSchema = z.discriminatedUnion('playbackMode', [
  z
    .object({
      ...actionDemoBaseShape,
      playbackMode: z.literal('official-embed'),
      officialEmbedReference: nonEmptyTextSchema,
      availability: z.literal('available'),
    })
    .strict(),
  z
    .object({
      ...actionDemoBaseShape,
      playbackMode: z.literal('external-original'),
      availability: z.literal('available'),
    })
    .strict(),
  z
    .object({
      ...actionDemoBaseShape,
      playbackMode: z.literal('unavailable'),
      availability: z.literal('unavailable'),
    })
    .strict(),
]);

const publishedActionDemoBaseShape = {
  ...actionDemoBaseShape,
  publicationState: z.literal('published'),
};

export const publishedActionDemoSchema = z.discriminatedUnion(
  'playbackMode',
  [
    z
      .object({
        ...publishedActionDemoBaseShape,
        playbackMode: z.literal('official-embed'),
        officialEmbedReference: nonEmptyTextSchema,
        availability: z.literal('available'),
      })
      .strict(),
    z
      .object({
        ...publishedActionDemoBaseShape,
        playbackMode: z.literal('external-original'),
        availability: z.literal('available'),
      })
      .strict(),
    z
      .object({
        ...publishedActionDemoBaseShape,
        playbackMode: z.literal('unavailable'),
        availability: z.literal('unavailable'),
      })
      .strict(),
  ],
);

const creatorSupplementBaseShape = {
  id: idSchema,
  creatorWorkId: idSchema,
  creatorId: idSchema,
  visibleTitle: nonEmptyTextSchema,
  summaryZh: nonEmptyTextSchema,
  purpose: nonEmptyTextSchema,
  topicIds: z.array(idSchema).min(1).refine((ids) => new Set(ids).size === ids.length, {
    message: 'creator supplement topic ids must be unique',
  }),
  restrictionNotes: nonEmptyTextsSchema,
  originalUrl: httpUrlSchema,
  lastCheckedAt: isoTimestampSchema,
  playbackMode: z.literal('external-original'),
  availability: z.literal('available'),
  publicationState: z.enum(['candidate', 'reviewed', 'published', 'rejected', 'retired']),
};

export const creatorSupplementSchema = z.object(creatorSupplementBaseShape).strict();
export const publishedCreatorSupplementSchema = z.object({
  ...creatorSupplementBaseShape,
  publicationState: z.literal('published'),
}).strict();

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
    creatorSupplements: z.array(creatorSupplementSchema).optional(),
    reviews: z.array(reviewRecordSchema),
  })
  .strict();

export const publicationValidationSummarySchema = z
  .object({
    authoritativeSourceCount: z.number().int().nonnegative(),
    creatorCandidateCounts: z.record(
      idSchema,
      z.number().int().nonnegative(),
    ),
    creatorPublishedCounts: z.record(
      idSchema,
      z.number().int().nonnegative(),
    ),
    coveredTopicCount: z.number().int().nonnegative(),
    coveredMovementCount: z.number().int().nonnegative(),
  })
  .strict();

export const snapshotManifestSchema = z
  .object({
    version: snapshotVersionSchema,
    createdAt: isoTimestampSchema,
    schemaVersion: z.literal('1'),
    publicationProfile: publicationProfileSchema,
    previousVersion: snapshotVersionSchema.nullable(),
    recordIds: z
      .object({
        creators: z.array(idSchema),
        sources: z.array(idSchema),
        contentItems: z.array(idSchema),
        claims: z.array(idSchema),
        evidenceRelations: z.array(idSchema),
        actionDemos: z.array(idSchema),
        creatorSupplements: z.array(idSchema).optional(),
        reviews: z.array(idSchema),
      })
      .strict(),
    contentFingerprints: z.record(idSchema, fingerprintSchema),
    validationSummary: publicationValidationSummarySchema,
    snapshotFingerprint: fingerprintSchema,
  })
  .strict();

export const activeSnapshotPointerSchema = z
  .object({
    version: snapshotVersionSchema,
  })
  .strict();

const publishedKnowledgeBundleSchema = z
  .object({
    schemaVersion: z.literal('1'),
    creators: z.array(publishedCreatorRecordSchema),
    sources: z.array(publishedSourceRecordSchema),
    contentItems: z.array(publishedContentItemSchema),
    claims: z.array(publishedKnowledgeClaimSchema),
    evidenceRelations: z.array(evidenceRelationSchema),
    actionDemos: z.array(publishedActionDemoSchema),
    creatorSupplements: z.array(publishedCreatorSupplementSchema).optional(),
    reviews: z.array(reviewRecordSchema),
  })
  .strict();

function sameValues(left: string[], right: string[]) {
  return (
    left.length === right.length &&
    left.every((value, index) => value === right[index])
  );
}

export const knowledgeSnapshotSchema = publishedKnowledgeBundleSchema
  .extend({
    manifest: snapshotManifestSchema,
  })
  .strict()
  .superRefine((snapshot, context) => {
    const expectedRecordIds = {
      creators: snapshot.creators.map(({ id }) => id),
      sources: snapshot.sources.map(({ id }) => id),
      contentItems: snapshot.contentItems.map(({ id }) => id),
      claims: snapshot.claims.map(({ id }) => id),
      evidenceRelations: snapshot.evidenceRelations.map(({ id }) => id),
      actionDemos: snapshot.actionDemos.map(({ id }) => id),
      ...(snapshot.creatorSupplements ? { creatorSupplements: snapshot.creatorSupplements.map(({ id }) => id) } : {}),
      reviews: snapshot.reviews.map(({ id }) => id),
    };
    const allRecordIds = Object.values(expectedRecordIds).flat();
    if (new Set(allRecordIds).size !== allRecordIds.length) {
      context.addIssue({
        code: 'custom',
        message: 'published snapshot record ids must be globally unique',
        path: ['manifest', 'recordIds'],
      });
    }

    for (const key of Object.keys(expectedRecordIds) as Array<
      keyof typeof expectedRecordIds
    >) {
      if (!sameValues(snapshot.manifest.recordIds[key] ?? [], expectedRecordIds[key] ?? [])) {
        context.addIssue({
          code: 'custom',
          message: `manifest.recordIds.${key} must match snapshot records`,
          path: ['manifest', 'recordIds', key],
        });
      }
    }

    const expectedFingerprints = new Map(
      [...snapshot.sources, ...snapshot.contentItems].map((record) => [
        record.id,
        record.contentFingerprint,
      ]),
    );
    const actualFingerprintIds = Object.keys(
      snapshot.manifest.contentFingerprints,
    );
    if (
      actualFingerprintIds.length !== expectedFingerprints.size ||
      actualFingerprintIds.some(
        (recordId) =>
          snapshot.manifest.contentFingerprints[recordId] !==
          expectedFingerprints.get(recordId),
      )
    ) {
      context.addIssue({
        code: 'custom',
        message: 'manifest.contentFingerprints must match source and content records',
        path: ['manifest', 'contentFingerprints'],
      });
    }
  });

const topicFilterSchema = z.enum([
  'training-frequency',
  'training-volume',
  'training-intensity',
  'progressive-overload',
  'exercise-learning',
  'rest-intervals',
  'warm-up',
  'recovery',
  'sleep',
  'fat-loss',
  'muscle-gain',
  'protein',
  'supplements',
]);

const movementFilterSchema = z.enum([
  'squat',
  'hinge-deadlift',
  'bench-press',
  'row',
  'vertical-pull',
  'overhead-press',
  'split-squat-lunge',
]);

export const knowledgeSearchRequestSchema = z
  .object({
    query: z.string().trim().min(1).max(200),
    topic: topicFilterSchema.optional(),
    movement: movementFilterSchema.optional(),
    population: z.literal('healthy-adult-beginners').optional(),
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
    claim: publishedKnowledgeClaimSchema,
    score: z.number().nonnegative(),
    sources: z.array(publishedSourceRecordSchema),
    relations: z.array(evidenceRelationSchema),
    creatorViewpoints: z.array(publishedCreatorContentItemSchema),
    actionDemos: z.array(publishedActionDemoSchema),
    creatorSupplements: z.array(publishedCreatorSupplementSchema).optional(),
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
export type CreatorShareLink = z.infer<typeof creatorShareLinkSchema>;
export type PublishedCreatorRecord = z.infer<
  typeof publishedCreatorRecordSchema
>;
export type SourceRecord = z.infer<typeof sourceRecordSchema>;
export type PublishedSourceRecord = z.infer<
  typeof publishedSourceRecordSchema
>;
export type ContentItem = z.infer<typeof contentItemSchema>;
export type PublishedContentItem = z.infer<typeof publishedContentItemSchema>;
export type KnowledgeClaim = z.infer<typeof knowledgeClaimSchema>;
export type PublishedKnowledgeClaim = z.infer<
  typeof publishedKnowledgeClaimSchema
>;
export type EvidenceRelation = z.infer<typeof evidenceRelationSchema>;
export type ActionDemo = z.infer<typeof actionDemoSchema>;
export type PublishedActionDemo = z.infer<typeof publishedActionDemoSchema>;
export type CreatorSupplement = z.infer<typeof creatorSupplementSchema>;
export type PublishedCreatorSupplement = z.infer<typeof publishedCreatorSupplementSchema>;
export type ReviewRecord = z.infer<typeof reviewRecordSchema>;
export type CandidateBundle = z.infer<typeof candidateBundleSchema>;
export type PublicationValidationSummary = z.infer<
  typeof publicationValidationSummarySchema
>;
export type PublicationProfile = z.infer<typeof publicationProfileSchema>;
export type SnapshotManifest = z.infer<typeof snapshotManifestSchema>;
export type ActiveSnapshotPointer = z.infer<
  typeof activeSnapshotPointerSchema
>;
export type KnowledgeSnapshot = z.infer<typeof knowledgeSnapshotSchema>;
export type KnowledgeSearchRequest = z.infer<
  typeof knowledgeSearchRequestSchema
>;
export type KnowledgeSearchResponse = z.infer<
  typeof knowledgeSearchResponseSchema
>;
export type KnowledgeSearchError = z.infer<typeof knowledgeSearchErrorSchema>;
