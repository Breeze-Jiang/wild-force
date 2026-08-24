import { describe, expect, it } from 'vitest';
import {
  actionDemoSchema,
  candidateBundleSchema,
  contentItemSchema,
  creatorRecordSchema,
  creatorShareLinkSchema,
  evidenceRelationSchema,
  knowledgeClaimSchema,
  knowledgeSearchRequestSchema,
  knowledgeSearchResponseSchema,
  knowledgeSnapshotSchema,
  reviewRecordSchema,
  sourceRecordSchema,
} from './knowledge';

const timestamp = '2026-08-06T00:00:00.000+00:00';
const hash = `sha256:${'a'.repeat(64)}`;
const validationSummary = {
  authoritativeSourceCount: 25,
  creatorCandidateCounts: {
    'creator-douyin-kaishengwang': 20,
    'creator-douyin-tanchengyi': 20,
  },
  creatorPublishedCounts: {
    'creator-douyin-kaishengwang': 10,
    'creator-douyin-tanchengyi': 10,
  },
  coveredTopicCount: 13,
  coveredMovementCount: 7,
} as const;

const creator = {
  id: 'creator-douyin-tanchengyi',
  platform: 'douyin',
  displayedName: '谭成义',
  displayedPlatformId: 'nishitiantan',
  professionalReferences: [],
  reviewedTopicScopes: [],
  admissionState: 'candidate',
  restrictionReasons: [],
  commercialSeparation: 'unknown',
  sampleAuditWorkIds: [],
} as const;

const creatorShareLink = {
  creatorId: 'creator-douyin-tanchengyi',
  publicShareUrl: 'https://v.douyin.com/example/',
  providedAt: timestamp,
  providedBy: 'product-owner',
} as const;

const admittedCreator = {
  ...creator,
  admissionState: 'admitted',
  canonicalProfileUrl: 'https://www.douyin.com/user/example',
  profileFingerprint: hash,
  identityVerificationMethod: 'Public share link and profile match.',
  professionalReferences: ['https://example.com/public-professional-profile'],
  reviewedTopicScopes: ['strength-training'],
  commercialSeparation: 'clear',
  sampleAuditWorkIds: Array.from(
    { length: 10 },
    (_, index) => `content-douyin-tanchengyi-sample-${index + 1}`,
  ),
  reviewer: 'product-owner',
  reviewedAt: timestamp,
  nextReviewAt: '2026-11-06T00:00:00.000+00:00',
} as const;

const source = {
  id: 'source-who-2020-physical-activity',
  kind: 'guideline',
  tier: 'A',
  authorsOrInstitution: ['World Health Organization'],
  title: 'WHO guidelines on physical activity and sedentary behaviour',
  originalUrl:
    'https://www.who.int/publications/i/item/9789240015128',
  publicationLabel: '25 November 2020',
  language: 'en',
  publisherDomain: 'who.int',
  retrievedAt: timestamp,
  contentFingerprint: hash,
  lastVerifiedAt: timestamp,
  licenseUseNote: 'Store metadata and a project-authored summary only.',
  fullContentStoragePermitted: false,
  reviewState: 'admitted',
  population: ['healthy adults'],
  geography: ['global'],
  applicability: ['general physical activity'],
  topicTags: ['training-frequency'],
} as const;

const contentItem = {
  id: 'content-who-2020-physical-activity',
  origin: {
    kind: 'source',
    sourceId: source.id,
  },
  contentKind: 'document',
  title: source.title,
  publishedAt: timestamp,
  originalUrl: source.originalUrl,
  availability: 'available',
  excerpt: 'Adults should also do muscle-strengthening activities.',
  summaryZh: '成年人应进行主要肌群强化活动。',
  contentFingerprint: hash,
  extractionMethod: 'publisher-metadata',
  commercialContent: false,
  risk: 'ordinary',
  reviewState: 'published',
} as const;

const claim = {
  id: 'claim-beginner-training-frequency',
  statementZh: '健康成年新手通常可以从每周两到三次力量训练开始。',
  topic: 'training-frequency',
  population: ['healthy adult beginners'],
  conditions: ['full-body resistance training'],
  exclusions: ['pain', 'injury', 'disease'],
  risk: 'ordinary',
  claimType: 'recommendation',
  evidenceStrength: 'moderate',
  publicationState: 'published',
  reviewerDecision: 'approve',
  singleSourceRationale: 'Current authoritative public-health guideline.',
  searchKeywords: ['新手训练频率'],
  synonyms: ['一周练几次'],
  relatedMovementIds: [],
} as const;

const relation = {
  id: 'relation-frequency-who-supports',
  claimId: claim.id,
  contentItemId: contentItem.id,
  relation: 'supports',
  supportedScope: 'Healthy adult muscle-strengthening frequency.',
  evidenceExcerpt: 'Muscle-strengthening activities on two or more days.',
  reviewerNote: 'Applies to general healthy adults.',
  evidenceTier: 'A',
  verifiedAt: timestamp,
} as const;

const demo = {
  id: 'demo-squat-tanchengyi-001',
  movementId: 'squat',
  creatorWorkId: 'content-douyin-tanchengyi-squat-001',
  creatorId: creator.id,
  visibleTitle: '深蹲动作演示',
  purpose: '学习基础深蹲动作模式。',
  targetArea: '下肢与躯干。',
  stepSummary: ['稳定站立。', '控制下蹲与起身。'],
  verifiedTechniquePoints: ['全程保持可控。'],
  commonErrors: ['失去平衡。'],
  safetyNotes: ['出现疼痛时停止并寻求专业帮助。'],
  playbackMode: 'external-original',
  originalUrl: 'https://www.douyin.com/video/1234567890123456789',
  availability: 'available',
  lastCheckedAt: timestamp,
  publicationState: 'published',
} as const;

const review = {
  id: 'review-source-who-2020-001',
  actor: 'product-owner',
  action: 'approve',
  occurredAt: timestamp,
  reason: 'Original publisher page and supported scope were checked.',
  affectedIds: [source.id, claim.id],
} as const;

const bundle = {
  schemaVersion: '1',
  creators: [creator],
  sources: [source],
  contentItems: [contentItem],
  claims: [claim],
  evidenceRelations: [relation],
  actionDemos: [demo],
  reviews: [review],
} as const;

describe('knowledge stored-object contracts', () => {
  it.each([
    [creatorRecordSchema, creator],
    [sourceRecordSchema, source],
    [contentItemSchema, contentItem],
    [knowledgeClaimSchema, claim],
    [evidenceRelationSchema, relation],
    [actionDemoSchema, demo],
    [reviewRecordSchema, review],
    [candidateBundleSchema, bundle],
  ])('accepts a valid strict record %#', (schema, value) => {
    expect(schema.parse(value)).toEqual(value);
  });

  it.each([
    [creatorRecordSchema, creator],
    [sourceRecordSchema, source],
    [contentItemSchema, contentItem],
    [knowledgeClaimSchema, claim],
    [evidenceRelationSchema, relation],
    [actionDemoSchema, demo],
    [reviewRecordSchema, review],
    [candidateBundleSchema, bundle],
  ])('rejects unknown fields on record %#', (schema, value) => {
    expect(
      schema.safeParse({ ...value, unreviewedPayload: true }).success,
    ).toBe(false);
  });

  it('requires identity evidence before creator admission', () => {
    expect(
      creatorRecordSchema.safeParse({
        ...creator,
        admissionState: 'admitted',
        reviewedTopicScopes: ['strength-training'],
        commercialSeparation: 'clear',
      }).success,
    ).toBe(false);

    expect(
      creatorRecordSchema.safeParse({
        ...creator,
        admissionState: 'restricted',
        canonicalProfileUrl: 'https://www.douyin.com/user/example',
        profileFingerprint: hash,
        identityVerificationMethod: 'Public share link and profile match.',
        professionalReferences: [
          'https://example.com/public-professional-profile',
        ],
        reviewer: 'product-owner',
        reviewedAt: timestamp,
        nextReviewAt: '2026-11-06T00:00:00.000+00:00',
        reviewedTopicScopes: ['exercise-demonstration'],
        restrictionReasons: ['Exercise demonstrations only.'],
        commercialSeparation: 'clear',
        sampleAuditWorkIds: Array.from(
          { length: 10 },
          (_, index) => `content-douyin-tanchengyi-sample-${index + 1}`,
        ),
      }).success,
    ).toBe(true);
  });

  it('keeps creator share-link intake strict and HTTP(S)-only', () => {
    expect(creatorShareLinkSchema.parse(creatorShareLink)).toEqual(
      creatorShareLink,
    );
    expect(
      creatorShareLinkSchema.safeParse({
        ...creatorShareLink,
        unreviewedPayload: true,
      }).success,
    ).toBe(false);
    expect(
      creatorShareLinkSchema.safeParse({
        ...creatorShareLink,
        publicShareUrl: 'javascript:alert(1)',
      }).success,
    ).toBe(false);
  });

  it('rejects creator admission without a ten-work audit and clear commercial separation', () => {
    expect(
      creatorRecordSchema.safeParse({
        ...admittedCreator,
        sampleAuditWorkIds: admittedCreator.sampleAuditWorkIds.slice(0, 9),
      }).success,
    ).toBe(false);
    expect(
      creatorRecordSchema.safeParse({
        ...admittedCreator,
        sampleAuditWorkIds: Array.from(
          { length: 10 },
          () => 'content-douyin-tanchengyi-sample-1',
        ),
      }).success,
    ).toBe(false);
    expect(
      creatorRecordSchema.safeParse({
        ...admittedCreator,
        commercialSeparation: 'ambiguous',
      }).success,
    ).toBe(false);
    expect(
      creatorRecordSchema.safeParse({
        ...admittedCreator,
        professionalReferences: [],
      }).success,
    ).toBe(false);
  });

  it('requires a complete candidate bundle', () => {
    expect(candidateBundleSchema.safeParse({ creators: [] }).success).toBe(
      false,
    );
  });

  it.each([
    [
      'creator professional reference',
      creatorRecordSchema,
      { ...creator, professionalReferences: ['javascript:alert(1)'] },
    ],
    [
      'creator canonical profile',
      creatorRecordSchema,
      { ...admittedCreator, canonicalProfileUrl: 'javascript:alert(1)' },
    ],
    [
      'source original',
      sourceRecordSchema,
      { ...source, originalUrl: 'javascript:alert(1)' },
    ],
    [
      'content original',
      contentItemSchema,
      { ...contentItem, originalUrl: 'javascript:alert(1)' },
    ],
    [
      'action demo original',
      actionDemoSchema,
      { ...demo, originalUrl: 'javascript:alert(1)' },
    ],
  ])('rejects a non-HTTP(S) URL for %s', (_label, schema, value) => {
    expect(schema.safeParse(value).success).toBe(false);
  });

  it.each(['data:text/html,hello', 'ftp://example.com/file'])(
    'rejects %s across every public URL field',
    (originalUrl) => {
      expect(
        creatorRecordSchema.safeParse({
          ...creator,
          professionalReferences: [originalUrl],
        }).success,
      ).toBe(false);
      expect(
        creatorRecordSchema.safeParse({
          ...admittedCreator,
          canonicalProfileUrl: originalUrl,
        }).success,
      ).toBe(false);
      expect(
        sourceRecordSchema.safeParse({ ...source, originalUrl }).success,
      ).toBe(false);
      expect(
        contentItemSchema.safeParse({ ...contentItem, originalUrl }).success,
      ).toBe(false);
      expect(
        actionDemoSchema.safeParse({ ...demo, originalUrl }).success,
      ).toBe(false);
    },
  );

  it('accepts a valid HTTP source URL', () => {
    expect(
      sourceRecordSchema.safeParse({
        ...source,
        originalUrl: 'http://example.com/source',
      }).success,
    ).toBe(true);
  });

  it('rejects an object that claims source and creator origins together', () => {
    expect(
      contentItemSchema.safeParse({
        ...contentItem,
        origin: {
          kind: 'source',
          sourceId: source.id,
          creatorId: creator.id,
        },
      }).success,
    ).toBe(false);
  });

  it('keeps source and creator content kinds aligned', () => {
    expect(
      contentItemSchema.safeParse({
        ...contentItem,
        contentKind: 'creator-work',
      }).success,
    ).toBe(false);
    expect(
      contentItemSchema.safeParse({
        ...contentItem,
        origin: { kind: 'creator', creatorId: creator.id },
        contentKind: 'document',
      }).success,
    ).toBe(false);
  });

  it('keeps playback mode, embed reference and availability aligned', () => {
    expect(
      actionDemoSchema.safeParse({
        ...demo,
        playbackMode: 'official-embed',
      }).success,
    ).toBe(false);
    expect(
      actionDemoSchema.safeParse({
        ...demo,
        availability: 'unavailable',
      }).success,
    ).toBe(false);
    expect(
      actionDemoSchema.safeParse({
        ...demo,
        playbackMode: 'unavailable',
        availability: 'unavailable',
      }).success,
    ).toBe(true);
  });
});

describe('knowledge snapshot contract', () => {
  const snapshot = {
    ...bundle,
    creators: [admittedCreator],
    manifest: {
      version: '2026-08-06.1',
      createdAt: timestamp,
      schemaVersion: '1',
      publicationProfile: 'full',
      previousVersion: null,
      recordIds: {
        creators: [creator.id],
        sources: [source.id],
        contentItems: [contentItem.id],
        claims: [claim.id],
        evidenceRelations: [relation.id],
        actionDemos: [demo.id],
        reviews: [review.id],
      },
      contentFingerprints: {
        [contentItem.id]: hash,
        [source.id]: hash,
      },
      validationSummary,
      snapshotFingerprint: hash,
    },
  } as const;

  it('accepts a published immutable manifest shape and rejects missing collections', () => {
    expect(knowledgeSnapshotSchema.parse(snapshot)).toEqual(snapshot);
    expect(
      knowledgeSnapshotSchema.safeParse({
        schemaVersion: '1',
        manifest: snapshot.manifest,
      }).success,
    ).toBe(false);
  });

  it('requires a strict nonnegative publication validation summary', () => {
    const manifestWithoutSummary = Object.fromEntries(
      Object.entries(snapshot.manifest).filter(
        ([key]) => key !== 'validationSummary',
      ),
    );
    expect(
      knowledgeSnapshotSchema.safeParse({
        ...snapshot,
        manifest: manifestWithoutSummary,
      }).success,
    ).toBe(false);
    expect(
      knowledgeSnapshotSchema.safeParse({
        ...snapshot,
        manifest: {
          ...snapshot.manifest,
          validationSummary: {
            ...validationSummary,
            authoritativeSourceCount: -1,
          },
        },
      }).success,
    ).toBe(false);
    expect(
      knowledgeSnapshotSchema.safeParse({
        ...snapshot,
        manifest: {
          ...snapshot.manifest,
          validationSummary: {
            ...validationSummary,
            unreviewedCount: 1,
          },
        },
      }).success,
    ).toBe(false);
  });

  it('rejects candidate records from a published snapshot', () => {
    expect(
      knowledgeSnapshotSchema.safeParse({
        ...snapshot,
        creators: [creator],
      }).success,
    ).toBe(false);
    expect(
      knowledgeSnapshotSchema.safeParse({
        ...snapshot,
        claims: [{ ...claim, publicationState: 'candidate' }],
      }).success,
    ).toBe(false);
    expect(
      knowledgeSnapshotSchema.safeParse({
        ...snapshot,
        contentItems: [
          { ...contentItem, reviewState: 'reviewed', availability: 'available' },
        ],
      }).success,
    ).toBe(false);
  });

  it('requires manifest ids and content fingerprints to match records', () => {
    expect(
      knowledgeSnapshotSchema.safeParse({
        ...snapshot,
        sources: [source, source],
        manifest: {
          ...snapshot.manifest,
          recordIds: {
            ...snapshot.manifest.recordIds,
            sources: [source.id, source.id],
          },
        },
      }).success,
    ).toBe(false);
    expect(
      knowledgeSnapshotSchema.safeParse({
        ...snapshot,
        manifest: {
          ...snapshot.manifest,
          recordIds: {
            ...snapshot.manifest.recordIds,
            evidenceRelations: [],
          },
        },
      }).success,
    ).toBe(false);
    expect(
      knowledgeSnapshotSchema.safeParse({
        ...snapshot,
        manifest: {
          ...snapshot.manifest,
          contentFingerprints: { [source.id]: hash },
        },
      }).success,
    ).toBe(false);
  });
});

describe('knowledge search contracts', () => {
  it('trims, bounds and defaults the request', () => {
    expect(
      knowledgeSearchRequestSchema.parse({ query: '  新手训练频率  ' }),
    ).toEqual({ query: '新手训练频率', limit: 8 });
    expect(
      knowledgeSearchRequestSchema.safeParse({ query: '', limit: 8 }).success,
    ).toBe(false);
    expect(
      knowledgeSearchRequestSchema.safeParse({
        query: '深蹲',
        limit: 21,
      }).success,
    ).toBe(false);
    expect(
      knowledgeSearchRequestSchema.safeParse({
        query: '深蹲',
        unknownFilter: true,
      }).success,
    ).toBe(false);
    expect(
      knowledgeSearchRequestSchema.safeParse({
        query: '深蹲',
        movement: 'unknown-movement',
      }).success,
    ).toBe(false);
  });

  it.each([
    {
      outcome: 'matched',
      snapshotVersion: '2026-08-06.1',
      query: '新手训练频率',
      interpretation: {
        normalizedTerms: ['新手训练频率'],
        topics: ['training-frequency'],
        movements: [],
      },
      results: [
        {
          claim,
          score: 100,
          sources: [source],
          relations: [relation],
          creatorViewpoints: [],
          actionDemos: [],
        },
      ],
    },
    {
      outcome: 'insufficient-evidence',
      snapshotVersion: '2026-08-06.1',
      query: '未知问题',
      interpretation: {
        normalizedTerms: ['未知问题'],
        topics: [],
        movements: [],
      },
      message: '当前已审核知识不足。',
    },
    {
      outcome: 'medical-safety-boundary',
      snapshotVersion: '2026-08-06.1',
      query: '膝盖疼怎么康复',
      interpretation: {
        normalizedTerms: ['膝盖疼怎么康复'],
        topics: [],
        movements: [],
      },
      message: '当前资料库不提供诊断、治疗或康复处方。',
    },
  ])('accepts the %s response variant', (response) => {
    expect(knowledgeSearchResponseSchema.safeParse(response).success).toBe(
      true,
    );
  });

  it('rejects fields from another outcome variant', () => {
    expect(
      knowledgeSearchResponseSchema.safeParse({
        outcome: 'insufficient-evidence',
        snapshotVersion: '2026-08-06.1',
        query: '未知问题',
        interpretation: {
          normalizedTerms: ['未知问题'],
          topics: [],
          movements: [],
        },
        message: '当前已审核知识不足。',
        results: [],
      }).success,
    ).toBe(false);
  });

  it('rejects unpublished records from matched results', () => {
    const matched = {
      outcome: 'matched',
      snapshotVersion: '2026-08-06.1',
      query: '新手训练频率',
      interpretation: {
        normalizedTerms: ['新手训练频率'],
        topics: ['training-frequency'],
        movements: [],
      },
      results: [
        {
          claim: { ...claim, publicationState: 'candidate' },
          score: 100,
          sources: [source],
          relations: [relation],
          creatorViewpoints: [],
          actionDemos: [],
        },
      ],
    };
    expect(knowledgeSearchResponseSchema.safeParse(matched).success).toBe(
      false,
    );
  });
});
