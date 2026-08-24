import type {
  ActionDemo,
  CandidateBundle,
  ContentItem,
  CreatorSupplement,
  CreatorRecord,
  EvidenceRelation,
  KnowledgeClaim,
  ReviewRecord,
  SourceRecord,
} from '@wild-force/contracts/knowledge';

const timestamp = '2026-08-06T00:00:00.000+00:00';

function syntheticFingerprint(value: number) {
  return `sha256:${value.toString(16).padStart(64, '0')}`;
}

export const REQUIRED_TOPICS = [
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
] as const;

export const REQUIRED_MOVEMENTS = [
  'squat',
  'hinge-deadlift',
  'bench-press',
  'row',
  'vertical-pull',
  'overhead-press',
  'split-squat-lunge',
] as const;

const creatorDefinitions = [
  {
    id: 'creator-douyin-tanchengyi',
    displayedName: '谭成义',
    displayedPlatformId: 'nishitiantan',
  },
  {
    id: 'creator-douyin-kaishengwang',
    displayedName: '凯圣王',
    displayedPlatformId: '68028191395',
  },
] as const;

export function buildCompleteFixture(): CandidateBundle {
  const sources: SourceRecord[] = Array.from({ length: 25 }, (_, index) => ({
    id: `source-synthetic-${String(index + 1).padStart(2, '0')}`,
    kind: index % 2 === 0 ? 'guideline' : 'systematic-review',
    tier: index % 3 === 0 ? 'A' : 'B',
    authorsOrInstitution: [`Synthetic authority ${index + 1}`],
    title: `Synthetic authoritative source ${index + 1}`,
    originalUrl: `https://example.test/authority/${index + 1}`,
    publicationLabel: 'Synthetic test fixture; not user-facing evidence.',
    language: 'en',
    publisherDomain: 'example.test',
    retrievedAt: timestamp,
    contentFingerprint: syntheticFingerprint(index + 1),
    lastVerifiedAt: timestamp,
    licenseUseNote: 'Synthetic test fixture only.',
    fullContentStoragePermitted: false,
    reviewState: 'admitted',
    population: ['healthy adult beginners'],
    geography: ['test-only'],
    applicability: ['contract and publication-gate tests only'],
    topicTags: [REQUIRED_TOPICS[index % REQUIRED_TOPICS.length]!],
  }));

  const authoritativeContent: ContentItem[] = sources.map((source) => ({
    id: `content-${source.id}`,
    origin: { kind: 'source', sourceId: source.id },
    contentKind: 'document',
    title: source.title,
    publishedAt: timestamp,
    originalUrl: source.originalUrl,
    availability: 'available',
    summaryZh: `${source.title} 的合成测试摘要。`,
    contentFingerprint: source.contentFingerprint,
    extractionMethod: 'project-summary',
    commercialContent: false,
    risk: 'ordinary',
    reviewState: 'published',
  }));

  const authoritativeClaims: KnowledgeClaim[] = REQUIRED_TOPICS.map(
    (topic, index) => ({
      id: `claim-synthetic-${topic}`,
      statementZh: `${topic} 的合成测试结论。`,
      topic,
      population: ['healthy adult beginners'],
      conditions: ['test fixture'],
      exclusions: ['medical advice'],
      risk: 'ordinary',
      claimType: 'recommendation',
      evidenceStrength: 'moderate',
      publicationState: 'published',
      reviewerDecision: 'approve',
      searchKeywords: [topic],
      synonyms: [`synthetic-${index + 1}`],
      relatedMovementIds: [],
    }),
  );

  const authoritativeRelations: EvidenceRelation[] = [];
  for (const [index, claim] of authoritativeClaims.entries()) {
    for (const sourceIndex of [index, (index + 13) % sources.length]) {
      const content = authoritativeContent[sourceIndex];
      const source = sources[sourceIndex];
      if (!content || !source) throw new Error('Synthetic source missing.');
      authoritativeRelations.push({
        id: `relation-${claim.id}-${source.id}`,
        claimId: claim.id,
        contentItemId: content.id,
        relation: 'supports',
        supportedScope: 'Synthetic healthy-adult scope.',
        evidenceExcerpt: 'Synthetic excerpt for validation tests.',
        reviewerNote: 'Synthetic relationship; not real evidence.',
        evidenceTier: source.tier,
        verifiedAt: timestamp,
      });
    }
  }

  const creatorWorks: ContentItem[] = [];
  const creatorClaims: KnowledgeClaim[] = [];
  const creatorRelations: EvidenceRelation[] = [];
  const creators: CreatorRecord[] = creatorDefinitions.map(
    (definition, creatorIndex) => {
      for (let workIndex = 0; workIndex < 20; workIndex += 1) {
        const number = String(workIndex + 1).padStart(2, '0');
        const workId = `content-${definition.id}-work-${number}`;
        const published = workIndex < 10;
        creatorWorks.push({
          id: workId,
          origin: { kind: 'creator', creatorId: definition.id },
          contentKind: 'creator-work',
          title: `Synthetic creator work ${number}`,
          publishedAt: timestamp,
          originalUrl: `https://example.test/douyin/${creatorIndex + 1}/${number}`,
          availability: 'available',
          summaryZh: '只用于验证创作者候选和发布阈值。',
          contentFingerprint: syntheticFingerprint(
            1_000 + creatorIndex * 20 + workIndex,
          ),
          extractionMethod: 'project-summary',
          commercialContent: false,
          risk: 'ordinary',
          reviewState: published ? 'published' : 'candidate',
        });

        if (published) {
          const claimId = `claim-${definition.id}-work-${number}`;
          creatorClaims.push({
            id: claimId,
            statementZh: `创作者作品 ${number} 的合成观点。`,
            topic: REQUIRED_TOPICS[workIndex % REQUIRED_TOPICS.length]!,
            population: ['healthy adult beginners'],
            conditions: ['test fixture'],
            exclusions: ['medical advice'],
            risk: 'ordinary',
            claimType: 'technique',
            evidenceStrength: 'moderate',
            publicationState: 'published',
            reviewerDecision: 'approve',
            searchKeywords: [`creator-work-${number}`],
            synonyms: [],
            relatedMovementIds: [
              REQUIRED_MOVEMENTS[workIndex % REQUIRED_MOVEMENTS.length]!,
            ],
          });
          creatorRelations.push(
            {
              id: `relation-${claimId}-${workId}`,
              claimId,
              contentItemId: workId,
              relation: 'demonstrates',
              supportedScope: 'Synthetic creator demonstration.',
              evidenceExcerpt: 'Synthetic creator excerpt.',
              reviewerNote: 'Test fixture only.',
              evidenceTier: 'C',
              verifiedAt: timestamp,
            },
            {
              id: `relation-${claimId}-${sources[workIndex]?.id ?? sources[0]?.id}`,
              claimId,
              contentItemId:
                authoritativeContent[workIndex]?.id ?? authoritativeContent[0]!.id,
              relation: 'supports',
              supportedScope: 'Synthetic authoritative support.',
              evidenceExcerpt: 'Synthetic authority excerpt.',
              reviewerNote: 'Test fixture only.',
              evidenceTier: sources[workIndex]?.tier ?? 'A',
              verifiedAt: timestamp,
            },
            {
              id: `relation-${claimId}-${sources[workIndex + 13]?.id ?? sources[13]?.id}`,
              claimId,
              contentItemId:
                authoritativeContent[workIndex + 13]?.id ??
                authoritativeContent[13]!.id,
              relation: 'qualifies',
              supportedScope: 'Second synthetic authoritative source.',
              evidenceExcerpt: 'Second synthetic authority excerpt.',
              reviewerNote: 'Test fixture only.',
              evidenceTier: sources[workIndex + 13]?.tier ?? 'B',
              verifiedAt: timestamp,
            },
          );
        }
      }

      const publishedWorkIds = creatorWorks
        .filter(
          (work) =>
            work.origin.kind === 'creator' &&
            work.origin.creatorId === definition.id &&
            work.reviewState === 'published',
        )
        .map(({ id }) => id);
      return {
        id: definition.id,
        platform: 'douyin',
        displayedName: definition.displayedName,
        displayedPlatformId: definition.displayedPlatformId,
        canonicalProfileUrl: `https://example.test/profile/${creatorIndex + 1}`,
        profileFingerprint: syntheticFingerprint(2_000 + creatorIndex),
        identityVerificationMethod: 'Synthetic profile fixture.',
        professionalReferences: [
          `https://example.test/professional/${creatorIndex + 1}`,
        ],
        reviewedTopicScopes: ['exercise-demonstration'],
        admissionState: 'admitted',
        restrictionReasons: [],
        commercialSeparation: 'clear',
        sampleAuditWorkIds: publishedWorkIds,
        reviewer: 'product-owner',
        reviewedAt: timestamp,
        nextReviewAt: '2026-11-06T00:00:00.000+00:00',
      };
    },
  );

  const actionDemos: ActionDemo[] = REQUIRED_MOVEMENTS.map(
    (movementId, index) => {
      const work = creatorWorks[index];
      if (!work || work.origin.kind !== 'creator') {
        throw new Error('Synthetic creator work missing.');
      }
      return {
        id: `demo-synthetic-${movementId}`,
        movementId,
        creatorWorkId: work.id,
        creatorId: work.origin.creatorId,
        visibleTitle: `${movementId} 合成动作演示`,
        purpose: '验证动作演示引用与覆盖率。',
        targetArea: '合成测试目标区域。',
        stepSummary: ['合成步骤一。'],
        verifiedTechniquePoints: ['合成技术点。'],
        commonErrors: ['合成常见错误。'],
        safetyNotes: ['合成安全提示。'],
        playbackMode: 'external-original',
        originalUrl: work.originalUrl,
        availability: 'available',
        lastCheckedAt: timestamp,
        publicationState: 'published',
      };
    },
  );
  const supplementWork = creatorWorks[0];
  if (!supplementWork || supplementWork.origin.kind !== 'creator') throw new Error('Synthetic supplement work missing.');
  const creatorSupplements: CreatorSupplement[] = [{
    id: 'creator-supplement-synthetic-frequency', creatorWorkId: supplementWork.id,
    creatorId: supplementWork.origin.creatorId, visibleTitle: '训练频率合成补充',
    summaryZh: '只用于验证非动作创作者参考资料。', purpose: '只作权威回答后的补充参考。',
    topicIds: ['training-frequency'], restrictionNotes: ['不作为个体处方'], originalUrl: supplementWork.originalUrl,
    lastCheckedAt: timestamp, playbackMode: 'external-original', availability: 'available', publicationState: 'published',
  }];

  const publishedIds = [
    ...creators.map(({ id }) => id),
    ...sources.map(({ id }) => id),
    ...authoritativeContent.map(({ id }) => id),
    ...creatorWorks
      .filter(({ reviewState }) => reviewState === 'published')
      .map(({ id }) => id),
    ...authoritativeClaims.map(({ id }) => id),
    ...creatorClaims.map(({ id }) => id),
    ...authoritativeRelations.map(({ id }) => id),
    ...creatorRelations.map(({ id }) => id),
    ...actionDemos.map(({ id }) => id),
    ...creatorSupplements.map(({ id }) => id),
  ];
  const reviews: ReviewRecord[] = [
    {
      id: 'review-synthetic-publication',
      actor: 'product-owner',
      action: 'approve',
      occurredAt: timestamp,
      reason: 'Synthetic complete-fixture publication approval.',
      affectedIds: publishedIds,
    },
  ];

  return {
    schemaVersion: '1',
    creators,
    sources,
    contentItems: [...authoritativeContent, ...creatorWorks],
    claims: [...authoritativeClaims, ...creatorClaims],
    evidenceRelations: [
      ...authoritativeRelations,
      ...creatorRelations,
    ],
    actionDemos,
    creatorSupplements,
    reviews,
  };
}
