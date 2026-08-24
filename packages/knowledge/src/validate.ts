import type {
  CandidateBundle,
  ContentItem,
  CreatorRecord,
  EvidenceRelation,
  KnowledgeClaim,
  KnowledgeSnapshot,
  PublicationValidationSummary,
} from '@wild-force/contracts/knowledge';

export const PUBLICATION_THRESHOLDS = {
  authoritativeSources: 25,
  creatorCandidatesPerCreator: 20,
  creatorPublishedPerCreator: 10,
} as const;

export const REQUIRED_CREATOR_IDS = [
  'creator-douyin-tanchengyi',
  'creator-douyin-kaishengwang',
] as const;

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

export type KnowledgeValidationErrorCode =
  | 'DUPLICATE_ID'
  | 'DANGLING_REFERENCE'
  | 'EVIDENCE_TIER_MISMATCH'
  | 'DUPLICATE_SOURCE_IDENTITY'
  | 'UNPUBLISHED_RECORD'
  | 'CREATOR_NOT_ADMITTED'
  | 'CREATOR_EVIDENCE_MISSING'
  | 'CLAIM_EVIDENCE_MISSING'
  | 'AUTHORITATIVE_SOURCE_UNUSED'
  | 'TOPIC_COVERAGE_MISSING'
  | 'MOVEMENT_DEMO_MISSING'
  | 'AUTHORITATIVE_SOURCE_THRESHOLD'
  | 'CREATOR_CANDIDATE_THRESHOLD'
  | 'CREATOR_PUBLISHED_THRESHOLD'
  | 'MEDICAL_CONTENT_FORBIDDEN'
  | 'COMMERCIAL_CONTENT_FORBIDDEN'
  | 'UNAVAILABLE_CONTENT_FORBIDDEN'
  | 'REVIEW_MISSING'
  | 'REVIEW_ORDER_AMBIGUOUS'
  | 'INVALID_REVIEW_ACTOR'
  | 'ACTION_DEMO_MISMATCH'
  | 'PUBLICATION_SUMMARY_MISMATCH';

export type KnowledgeValidationError = {
  code: KnowledgeValidationErrorCode;
  recordId: string;
  message: string;
};

export type PublicationValidationResult = {
  errors: KnowledgeValidationError[];
  summary: PublicationValidationSummary;
};

export type PublicationProfile = 'full' | 'authority-core';

function error(
  code: KnowledgeValidationErrorCode,
  recordId: string,
  message: string,
): KnowledgeValidationError {
  return { code, recordId, message };
}

function sortErrors(errors: KnowledgeValidationError[]) {
  return errors.sort(
    (left, right) =>
      compareCodePoints(left.code, right.code) ||
      compareCodePoints(left.recordId, right.recordId) ||
      compareCodePoints(left.message, right.message),
  );
}

function compareCodePoints(left: string, right: string) {
  return left < right ? -1 : left > right ? 1 : 0;
}

function isAutomatedReviewActor(actor: string) {
  const normalized = actor.trim().toLowerCase();
  const tokens = normalized.split(/[^a-z0-9]+/).filter(Boolean);
  return (
    normalized.length === 0 ||
    /人工智能|模型|智能体/.test(normalized) ||
    tokens.some((token) =>
      /^(?:ai|aiagent|aibot|agent|automatic|automated|automation|automator|bot|gpt\d*|llm|machine|model|synthetic)$/.test(token),
    )
  );
}

function recordsWithIds(bundle: CandidateBundle) {
  return [
    ...bundle.creators,
    ...bundle.sources,
    ...bundle.contentItems,
    ...bundle.claims,
    ...bundle.evidenceRelations,
    ...bundle.actionDemos,
    ...(bundle.creatorSupplements ?? []),
    ...bundle.reviews,
  ];
}

export function validateCandidateBundle(
  bundle: CandidateBundle,
): KnowledgeValidationError[] {
  const errors: KnowledgeValidationError[] = [];
  const records = recordsWithIds(bundle);
  const idCounts = new Map<string, number>();
  for (const record of records) {
    idCounts.set(record.id, (idCounts.get(record.id) ?? 0) + 1);
  }
  for (const [recordId, count] of idCounts) {
    if (count > 1) {
      errors.push(
        error(
          'DUPLICATE_ID',
          recordId,
          `Stable id appears ${count} times.`,
        ),
      );
    }
  }

  const creatorIds = new Set(bundle.creators.map(({ id }) => id));
  const sourceIds = new Set(bundle.sources.map(({ id }) => id));
  const contentIds = new Set(bundle.contentItems.map(({ id }) => id));
  const contentById = new Map(
    bundle.contentItems.map((item) => [item.id, item]),
  );
  const sourceById = new Map(bundle.sources.map((source) => [source.id, source]));
  const claimIds = new Set(bundle.claims.map(({ id }) => id));
  const allIds = new Set(records.map(({ id }) => id));

  for (const item of bundle.contentItems) {
    const originExists =
      item.origin.kind === 'creator'
        ? creatorIds.has(item.origin.creatorId)
        : sourceIds.has(item.origin.sourceId);
    if (!originExists) {
      errors.push(
        error(
          'DANGLING_REFERENCE',
          item.id,
          `Content origin ${item.origin.kind} does not exist.`,
        ),
      );
    }
  }

  for (const relation of bundle.evidenceRelations) {
    if (!claimIds.has(relation.claimId)) {
      errors.push(
        error(
          'DANGLING_REFERENCE',
          relation.id,
          `Claim ${relation.claimId} does not exist.`,
        ),
      );
    }
    if (!contentIds.has(relation.contentItemId)) {
      errors.push(
        error(
          'DANGLING_REFERENCE',
          relation.id,
          `Content item ${relation.contentItemId} does not exist.`,
        ),
      );
    }
    const relatedContent = contentById.get(relation.contentItemId);
    if (relatedContent?.origin.kind === 'creator' && relation.evidenceTier !== 'C') {
      errors.push(
        error(
          'EVIDENCE_TIER_MISMATCH',
          relation.id,
          'Creator content must use evidence tier C.',
        ),
      );
    }
    if (relatedContent?.origin.kind === 'source') {
      const relatedSource = sourceById.get(relatedContent.origin.sourceId);
      if (relatedSource && relation.evidenceTier !== relatedSource.tier) {
        errors.push(
          error(
            'EVIDENCE_TIER_MISMATCH',
            relation.id,
            `Relation tier ${relation.evidenceTier} does not match source tier ${relatedSource.tier}.`,
          ),
        );
      }
    }
  }

  for (const demo of bundle.actionDemos) {
    if (!creatorIds.has(demo.creatorId)) {
      errors.push(
        error(
          'DANGLING_REFERENCE',
          demo.id,
          `Creator ${demo.creatorId} does not exist.`,
        ),
      );
    }
    if (!contentIds.has(demo.creatorWorkId)) {
      errors.push(
        error(
          'DANGLING_REFERENCE',
          demo.id,
          `Creator work ${demo.creatorWorkId} does not exist.`,
        ),
      );
    }
  }

  for (const supplement of bundle.creatorSupplements ?? []) {
    if (!creatorIds.has(supplement.creatorId)) {
      errors.push(error('DANGLING_REFERENCE', supplement.id, `Creator ${supplement.creatorId} does not exist.`));
    }
    const work = contentById.get(supplement.creatorWorkId);
    if (!work || work.origin.kind !== 'creator' || work.origin.creatorId !== supplement.creatorId) {
      errors.push(error('DANGLING_REFERENCE', supplement.id, `Creator work ${supplement.creatorWorkId} does not match creator ${supplement.creatorId}.`));
    }
  }

  for (const review of bundle.reviews) {
    if (isAutomatedReviewActor(review.actor)) {
      errors.push(
        error(
          'INVALID_REVIEW_ACTOR',
          review.id,
          'Automated systems cannot be recorded as the human reviewer.',
        ),
      );
    }
    for (const affectedId of review.affectedIds) {
      if (!allIds.has(affectedId)) {
        errors.push(
          error(
            'DANGLING_REFERENCE',
            review.id,
            `Reviewed record ${affectedId} does not exist.`,
          ),
        );
      }
    }
  }

  return sortErrors(errors);
}

function publishedClaims(bundle: CandidateBundle) {
  return bundle.claims.filter(
    ({ publicationState }) => publicationState === 'published',
  );
}

function authorityRelationsForClaim(
  claim: KnowledgeClaim,
  relations: EvidenceRelation[],
  contentById: Map<string, ContentItem>,
  admittedSourceIds: Set<string>,
) {
  return relations.filter((relation) => {
    if (
      relation.claimId !== claim.id ||
      !['supports', 'qualifies'].includes(relation.relation) ||
      !['A', 'B'].includes(relation.evidenceTier)
    ) {
      return false;
    }
    const content = contentById.get(relation.contentItemId);
    return (
      content?.origin.kind === 'source' &&
      content.reviewState === 'published' &&
      admittedSourceIds.has(content.origin.sourceId)
    );
  });
}

function creatorIsPublished(
  creator: CreatorRecord | undefined,
): creator is Extract<
  CreatorRecord,
  { admissionState: 'admitted' | 'restricted' }
> {
  return (
    creator?.admissionState === 'admitted' ||
    creator?.admissionState === 'restricted'
  );
}

export function validatePublicationBundle(
  bundle: CandidateBundle,
): PublicationValidationResult {
  const errors = validateCandidateBundle(bundle);
  const creatorsById = new Map(
    bundle.creators.map((creator) => [creator.id, creator]),
  );
  const sourcesById = new Map(bundle.sources.map((source) => [source.id, source]));
  const contentById = new Map(
    bundle.contentItems.map((item) => [item.id, item]),
  );
  const claims = publishedClaims(bundle);
  const admittedSources = bundle.sources.filter(
    ({ reviewState }) => reviewState === 'admitted',
  );
  const admittedSourceIds = new Set(admittedSources.map(({ id }) => id));
  const latestReviewById = new Map<
    string,
    CandidateBundle['reviews'][number]
  >();
  const reviewIdByRecordAndTime = new Map<string, string>();
  const ambiguousReviewIds = new Set<string>();
  for (const review of bundle.reviews) {
    for (const affectedId of review.affectedIds) {
      const recordAndTime = `${affectedId}\u0000${review.occurredAt}`;
      const existingReviewId = reviewIdByRecordAndTime.get(recordAndTime);
      if (existingReviewId && existingReviewId !== review.id) {
        ambiguousReviewIds.add(affectedId);
      } else {
        reviewIdByRecordAndTime.set(recordAndTime, review.id);
      }
      const current = latestReviewById.get(affectedId);
      if (!current || current.occurredAt < review.occurredAt) {
        latestReviewById.set(affectedId, review);
      }
    }
  }
  for (const recordId of ambiguousReviewIds) {
    errors.push(
      error(
        'REVIEW_ORDER_AMBIGUOUS',
        recordId,
        'Multiple review actions share the same timestamp, so the latest human decision is ambiguous.',
      ),
    );
  }
  const publicationReviewAllows = (recordId: string) => {
    const review = latestReviewById.get(recordId);
    return (
      !ambiguousReviewIds.has(recordId) &&
      review !== undefined &&
      !isAutomatedReviewActor(review.actor) &&
      (review.action === 'approve' || review.action === 'restrict')
    );
  };

  const uniqueSourceUrls = new Set<string>();
  const uniqueSourceFingerprints = new Set<string>();
  for (const source of admittedSources) {
    if (
      uniqueSourceUrls.has(source.originalUrl) ||
      uniqueSourceFingerprints.has(source.contentFingerprint)
    ) {
      errors.push(
        error(
          'DUPLICATE_SOURCE_IDENTITY',
          source.id,
          'Admitted sources must have unique original URLs and content fingerprints.',
        ),
      );
    }
    uniqueSourceUrls.add(source.originalUrl);
    uniqueSourceFingerprints.add(source.contentFingerprint);
  }

  const creatorCandidateCounts: Record<string, number> = {};
  const creatorPublishedCounts: Record<string, number> = {};
  for (const creatorId of REQUIRED_CREATOR_IDS) {
    const creator = creatorsById.get(creatorId);
    const works = bundle.contentItems.filter(
      (item) =>
        item.origin.kind === 'creator' &&
        item.origin.creatorId === creatorId &&
        item.availability === 'available' &&
        item.commercialContent === false &&
        item.risk === 'ordinary' &&
        !['rejected', 'retired'].includes(item.reviewState),
    );
    creatorCandidateCounts[creatorId] = works.length;
    creatorPublishedCounts[creatorId] = works.filter(
      ({ reviewState }) => reviewState === 'published',
    ).length;

    if (!creator) {
      errors.push(
        error(
          'CREATOR_NOT_ADMITTED',
          creatorId,
          'Required creator record is missing.',
        ),
      );
    }
    if (works.length < PUBLICATION_THRESHOLDS.creatorCandidatesPerCreator) {
      errors.push(
        error(
          'CREATOR_CANDIDATE_THRESHOLD',
          creatorId,
          `Creator has ${works.length} eligible candidates; ${PUBLICATION_THRESHOLDS.creatorCandidatesPerCreator} are required.`,
        ),
      );
    }
    if (
      creatorPublishedCounts[creatorId]! <
      PUBLICATION_THRESHOLDS.creatorPublishedPerCreator
    ) {
      errors.push(
        error(
          'CREATOR_PUBLISHED_THRESHOLD',
          creatorId,
          `Creator has ${creatorPublishedCounts[creatorId]} published works; ${PUBLICATION_THRESHOLDS.creatorPublishedPerCreator} are required.`,
        ),
      );
    }
  }

  if (
    admittedSources.length < PUBLICATION_THRESHOLDS.authoritativeSources
  ) {
    errors.push(
      error(
        'AUTHORITATIVE_SOURCE_THRESHOLD',
        'bundle',
        `Only ${admittedSources.length} authoritative sources are admitted; ${PUBLICATION_THRESHOLDS.authoritativeSources} are required.`,
      ),
    );
  }

  const publishedContent = bundle.contentItems.filter(
    ({ reviewState }) => reviewState === 'published',
  );
  for (const item of publishedContent) {
    if (item.risk === 'medical-high-risk') {
      errors.push(
        error(
          'MEDICAL_CONTENT_FORBIDDEN',
          item.id,
          'Medical high-risk content cannot publish in this slice.',
        ),
      );
    }
    if (item.commercialContent) {
      errors.push(
        error(
          'COMMERCIAL_CONTENT_FORBIDDEN',
          item.id,
          'Commercial content cannot publish.',
        ),
      );
    }
    if (item.availability !== 'available') {
      errors.push(
        error(
          'UNAVAILABLE_CONTENT_FORBIDDEN',
          item.id,
          'Unavailable content cannot publish.',
        ),
      );
    }
    if (item.origin.kind === 'creator') {
      const creator = creatorsById.get(item.origin.creatorId);
      if (!creatorIsPublished(creator)) {
        errors.push(
          error(
            'CREATOR_NOT_ADMITTED',
            item.id,
            `Creator ${item.origin.creatorId} is not admitted or restricted.`,
          ),
        );
      }
    }
  }

  const validClaimIds = new Set<string>();
  for (const claim of claims) {
    let claimCanCoverTopic = publicationReviewAllows(claim.id);
    if (claim.risk === 'medical-high-risk') {
      errors.push(
        error(
          'MEDICAL_CONTENT_FORBIDDEN',
          claim.id,
          'Medical high-risk claims cannot publish in this slice.',
        ),
      );
      claimCanCoverTopic = false;
    }
    const claimRelations = bundle.evidenceRelations.filter(
      ({ claimId }) => claimId === claim.id,
    );
    for (const relation of claimRelations) {
      if (contentById.get(relation.contentItemId)?.reviewState !== 'published') {
        errors.push(
          error(
            'UNPUBLISHED_RECORD',
            relation.id,
            `Published claim ${claim.id} references unpublished content.`,
          ),
        );
        claimCanCoverTopic = false;
      }
    }

    const authorityRelations = authorityRelationsForClaim(
      claim,
      claimRelations,
      contentById,
      admittedSourceIds,
    ).filter((relation) => {
      const content = contentById.get(relation.contentItemId);
      if (content?.origin.kind !== 'source') return false;
      return (
        content.availability === 'available' &&
        content.commercialContent === false &&
        content.risk === 'ordinary' &&
        publicationReviewAllows(relation.id) &&
        publicationReviewAllows(content.id) &&
        publicationReviewAllows(content.origin.sourceId)
      );
    });
    const authoritySources = authorityRelations.flatMap((relation) => {
      const content = contentById.get(relation.contentItemId);
      if (content?.origin.kind !== 'source') return [];
      const source = sourcesById.get(content.origin.sourceId);
      return source ? [source] : [];
    });
    const independentSourceIds = new Set(authoritySources.map(({ id }) => id));
    const independentSourceUrls = new Set(
      authoritySources.map(({ originalUrl }) => originalUrl),
    );
    const independentSourceFingerprints = new Set(
      authoritySources.map(({ contentFingerprint }) => contentFingerprint),
    );
    const independentSourceCount = Math.min(
      independentSourceIds.size,
      independentSourceUrls.size,
      independentSourceFingerprints.size,
    );
    const rationaleReview = latestReviewById.get(claim.id);
    const singleSourceAllowed =
      independentSourceCount === 1 &&
      claim.singleSourceRationale !== undefined &&
      rationaleReview !== undefined &&
      publicationReviewAllows(claim.id) &&
      rationaleReview.reason.includes(claim.singleSourceRationale) &&
      [...independentSourceIds].some((sourceId) => {
        const source = sourcesById.get(sourceId);
        return source?.kind === 'guideline' || source?.kind === 'position-stand';
      });
    const hasCreatorRelation = claimRelations.some((relation) => {
      const content = contentById.get(relation.contentItemId);
      return content?.origin.kind === 'creator';
    });
    if (independentSourceCount < 2 && !singleSourceAllowed) {
      errors.push(
        error(
          hasCreatorRelation
            ? 'CREATOR_EVIDENCE_MISSING'
            : 'CLAIM_EVIDENCE_MISSING',
          claim.id,
          'Published claim lacks two independent Tier A/B sources or an approved single-guideline rationale.',
        ),
      );
      claimCanCoverTopic = false;
    }
    if (claimCanCoverTopic) {
      validClaimIds.add(claim.id);
    }
  }

  for (const source of admittedSources) {
    const sourceContentIds = new Set(
      bundle.contentItems
        .filter(
          (item) =>
            item.origin.kind === 'source' && item.origin.sourceId === source.id,
        )
        .map(({ id }) => id),
    );
    const used = bundle.evidenceRelations.some(
      (relation) =>
        sourceContentIds.has(relation.contentItemId) &&
        claims.some(({ id }) => id === relation.claimId),
    );
    if (!used) {
      errors.push(
        error(
          'AUTHORITATIVE_SOURCE_UNUSED',
          source.id,
          'Admitted authoritative source is not mapped to a published claim.',
        ),
      );
    }
  }

  const validPublishedDemoIds = new Set<string>();
  for (const demo of bundle.actionDemos.filter(
    ({ publicationState }) => publicationState === 'published',
  )) {
    const work = contentById.get(demo.creatorWorkId);
    const creator = creatorsById.get(demo.creatorId);
    const hasInvalidWorkReference =
      work === undefined ||
      work.reviewState !== 'published' ||
      work.origin.kind !== 'creator' ||
      work.origin.creatorId !== demo.creatorId ||
      !creatorIsPublished(creator);
    if (hasInvalidWorkReference) {
      errors.push(
        error(
          'UNPUBLISHED_RECORD',
          demo.id,
          'Published action demo must reference a published work from an admitted or restricted creator.',
        ),
      );
    }
    const matchingClaimExists = claims.some(
      (claim) =>
        validClaimIds.has(claim.id) &&
        claim.relatedMovementIds.includes(demo.movementId) &&
        bundle.evidenceRelations.some(
          (relation) =>
            relation.claimId === claim.id &&
            relation.contentItemId === demo.creatorWorkId &&
            relation.relation === 'demonstrates' &&
            relation.evidenceTier === 'C' &&
            publicationReviewAllows(relation.id),
        ),
    );
    const demoMatchesWork =
      work === undefined ||
      work.originalUrl !== demo.originalUrl ||
      work.availability !== demo.availability ||
      work.availability !== 'available' ||
      work.commercialContent ||
      work.risk !== 'ordinary' ||
      !matchingClaimExists;
    if (demoMatchesWork) {
      errors.push(
        error(
          'ACTION_DEMO_MISMATCH',
          demo.id,
          'Action demo must match the reviewed work URL, availability and movement claim.',
        ),
      );
    }
    if (
      !hasInvalidWorkReference &&
      !demoMatchesWork &&
      publicationReviewAllows(demo.id) &&
      publicationReviewAllows(demo.creatorWorkId) &&
      publicationReviewAllows(demo.creatorId)
    ) {
      validPublishedDemoIds.add(demo.id);
    }
  }

  for (const supplement of (bundle.creatorSupplements ?? []).filter(({ publicationState }) => publicationState === 'published')) {
    const work = contentById.get(supplement.creatorWorkId);
    const creator = creatorsById.get(supplement.creatorId);
    const topicMatches = supplement.topicIds.every((topic) => claims.some((claim) => validClaimIds.has(claim.id) && claim.topic === topic));
    if (
      !work || work.reviewState !== 'published' || work.origin.kind !== 'creator' ||
      work.origin.creatorId !== supplement.creatorId || !creatorIsPublished(creator) ||
      work.originalUrl !== supplement.originalUrl || work.availability !== 'available' ||
      work.commercialContent || work.risk !== 'ordinary' || !topicMatches
    ) {
      errors.push(error('UNPUBLISHED_RECORD', supplement.id, 'Published creator supplement must match an eligible published work, creator and authority-backed topic.'));
    }
    if (!publicationReviewAllows(supplement.id) || !publicationReviewAllows(supplement.creatorWorkId) || !publicationReviewAllows(supplement.creatorId)) {
      errors.push(error('REVIEW_MISSING', supplement.id, 'Published creator supplement and its creator/work require approve or restrict reviews.'));
    }
  }

  const coveredTopics = new Set(
    claims
      .filter(({ id }) => validClaimIds.has(id))
      .map(({ topic }) => topic),
  );
  for (const topic of REQUIRED_TOPICS) {
    if (!coveredTopics.has(topic)) {
      errors.push(
        error(
          'TOPIC_COVERAGE_MISSING',
          topic,
          `Required topic ${topic} has no published claim.`,
        ),
      );
    }
  }

  const coveredMovements = new Set(
    bundle.actionDemos
      .filter(({ id }) => validPublishedDemoIds.has(id))
      .map(({ movementId }) => movementId),
  );
  for (const movement of REQUIRED_MOVEMENTS) {
    if (!coveredMovements.has(movement)) {
      errors.push(
        error(
          'MOVEMENT_DEMO_MISSING',
          movement,
          `Required movement ${movement} has no published action demonstration.`,
        ),
      );
    }
  }

  const recordsRequiringReview = [
    ...bundle.creators.filter(creatorIsPublished),
    ...admittedSources,
    ...publishedContent,
    ...claims,
    ...bundle.evidenceRelations.filter((relation) =>
      claims.some(({ id }) => id === relation.claimId),
    ),
    ...bundle.actionDemos.filter(
      ({ publicationState }) => publicationState === 'published',
    ),
    ...(bundle.creatorSupplements ?? []).filter(({ publicationState }) => publicationState === 'published'),
  ];
  for (const record of recordsRequiringReview) {
    if (!publicationReviewAllows(record.id)) {
      errors.push(
        error(
          'REVIEW_MISSING',
          record.id,
          'Published record has no approve or restrict review action.',
        ),
      );
    }
  }

  return {
    errors: sortErrors(errors),
    summary: {
      authoritativeSourceCount: admittedSources.length,
      creatorCandidateCounts,
      creatorPublishedCounts,
      coveredTopicCount: REQUIRED_TOPICS.filter((topic) =>
        coveredTopics.has(topic),
      ).length,
      coveredMovementCount: REQUIRED_MOVEMENTS.filter((movement) =>
        coveredMovements.has(movement),
      ).length,
    },
  };
}

/**
 * Validates the authority-only initial snapshot. This profile deliberately
 * ignores creator and movement thresholds; creator material is kept in the
 * candidate graph for a later supplement flow and is never projected into the
 * authority-core snapshot.
 */
export function validateAuthorityCoreBundle(
  bundle: CandidateBundle,
): PublicationValidationResult {
  const errors = validateCandidateBundle(bundle);
  const sourcesById = new Map(bundle.sources.map((source) => [source.id, source]));
  const contentById = new Map(
    bundle.contentItems.map((item) => [item.id, item]),
  );
  const admittedSources = bundle.sources.filter(
    ({ reviewState }) => reviewState === 'admitted',
  );
  const admittedSourceIds = new Set(admittedSources.map(({ id }) => id));
  const publishedOfficialContent = bundle.contentItems.filter(
    (item) =>
      item.reviewState === 'published' &&
      item.origin.kind === 'source',
  );
  const publishedClaims = bundle.claims.filter(
    (claim) => claim.publicationState === 'published',
  );

  const latestReviewById = new Map<
    string,
    CandidateBundle['reviews'][number]
  >();
  const reviewIdByRecordAndTime = new Map<string, string>();
  const ambiguousReviewIds = new Set<string>();
  for (const review of bundle.reviews) {
    for (const affectedId of review.affectedIds) {
      const key = `${affectedId}\u0000${review.occurredAt}`;
      const prior = reviewIdByRecordAndTime.get(key);
      if (prior && prior !== review.id) ambiguousReviewIds.add(affectedId);
      else reviewIdByRecordAndTime.set(key, review.id);
      const current = latestReviewById.get(affectedId);
      if (!current || current.occurredAt < review.occurredAt) {
        latestReviewById.set(affectedId, review);
      }
    }
  }
  const reviewAllows = (recordId: string) => {
    const review = latestReviewById.get(recordId);
    return (
      review !== undefined &&
      !ambiguousReviewIds.has(recordId) &&
      !isAutomatedReviewActor(review.actor) &&
      (review.action === 'approve' || review.action === 'restrict')
    );
  };

  if (admittedSources.length < PUBLICATION_THRESHOLDS.authoritativeSources) {
    errors.push(
      error(
        'AUTHORITATIVE_SOURCE_THRESHOLD',
        'bundle',
        `Only ${admittedSources.length} authoritative sources are admitted; ${PUBLICATION_THRESHOLDS.authoritativeSources} are required for authority-core.`,
      ),
    );
  }

  for (const item of publishedOfficialContent) {
    const sourceId = item.origin.kind === 'source' ? item.origin.sourceId : '';
    const source = sourcesById.get(sourceId);
    if (
      source === undefined ||
      !admittedSourceIds.has(sourceId) ||
      item.availability !== 'available' ||
      item.commercialContent ||
      item.risk !== 'ordinary'
    ) {
      errors.push(
        error(
          'UNPUBLISHED_RECORD',
          item.id,
          'Authority-core content must be available, non-commercial, ordinary-risk content from an admitted source.',
        ),
      );
    }
    if (!reviewAllows(item.id) || !reviewAllows(sourceId)) {
      errors.push(
        error(
          'REVIEW_MISSING',
          item.id,
          'Authority-core content and its source require an approve or restrict human review.',
        ),
      );
    }
  }

  const validClaimIds = new Set<string>();
  const usedSourceIds = new Set<string>();
  for (const claim of publishedClaims) {
    let claimValid = claim.risk === 'ordinary' && reviewAllows(claim.id);
    if (claim.risk === 'medical-high-risk') {
      errors.push(
        error(
          'MEDICAL_CONTENT_FORBIDDEN',
          claim.id,
          'Medical high-risk claims cannot publish in authority-core.',
        ),
      );
      claimValid = false;
    }
    const relations = bundle.evidenceRelations.filter(
      (relation) =>
        relation.claimId === claim.id &&
        ['supports', 'qualifies'].includes(relation.relation) &&
        ['A', 'B'].includes(relation.evidenceTier),
    );
    const authorityRelations = relations.filter((relation) => {
      const content = contentById.get(relation.contentItemId);
      if (content?.origin.kind !== 'source') return false;
      const source = sourcesById.get(content.origin.sourceId);
      return (
        content.reviewState === 'published' &&
        content.availability === 'available' &&
        content.commercialContent === false &&
        content.risk === 'ordinary' &&
        source?.reviewState === 'admitted' &&
        reviewAllows(relation.id) &&
        reviewAllows(content.id) &&
        reviewAllows(source.id)
      );
    });
    const sourceIds = new Set(
      authorityRelations.flatMap((relation) => {
        const content = contentById.get(relation.contentItemId);
        return content?.origin.kind === 'source' ? [content.origin.sourceId] : [];
      }),
    );
    const sourceUrls = new Set(
      [...sourceIds]
        .map((sourceId) => sourcesById.get(sourceId)?.originalUrl)
        .filter((url): url is string => Boolean(url)),
    );
    const sourceFingerprints = new Set(
      [...sourceIds]
        .map((sourceId) => sourcesById.get(sourceId)?.contentFingerprint)
        .filter((fingerprint): fingerprint is string => Boolean(fingerprint)),
    );
    const independentSourceCount = Math.min(
      sourceIds.size,
      sourceUrls.size,
      sourceFingerprints.size,
    );
    const claimReview = latestReviewById.get(claim.id);
    const singleSourceAllowed =
      independentSourceCount === 1 &&
      claim.singleSourceRationale !== undefined &&
      claimReview !== undefined &&
      claimReview.reason.includes(claim.singleSourceRationale) &&
      [...sourceIds].some((sourceId) => {
        const source = sourcesById.get(sourceId);
        return source?.kind === 'guideline' || source?.kind === 'position-stand';
      });
    if (independentSourceCount < 2 && !singleSourceAllowed) {
      errors.push(
        error(
          'CLAIM_EVIDENCE_MISSING',
          claim.id,
          'Authority-core claim lacks two independent Tier A/B sources or an approved single-guideline rationale.',
        ),
      );
      claimValid = false;
    }
    if (claimValid) {
      validClaimIds.add(claim.id);
      for (const sourceId of sourceIds) usedSourceIds.add(sourceId);
    }
  }

  for (const source of admittedSources) {
    if (!usedSourceIds.has(source.id)) {
      errors.push(
        error(
          'AUTHORITATIVE_SOURCE_UNUSED',
          source.id,
          'Admitted authority-core source is not mapped to a valid published claim.',
        ),
      );
    }
  }

  const coveredTopics = new Set(
    publishedClaims
      .filter(({ id }) => validClaimIds.has(id))
      .map(({ topic }) => topic),
  );
  for (const topic of REQUIRED_TOPICS) {
    if (!coveredTopics.has(topic)) {
      errors.push(
        error(
          'TOPIC_COVERAGE_MISSING',
          topic,
          `Required topic ${topic} has no valid authority-core claim.`,
        ),
      );
    }
  }

  return {
    errors: sortErrors(errors),
    summary: {
      authoritativeSourceCount: admittedSources.length,
      creatorCandidateCounts: {},
      creatorPublishedCounts: {},
      coveredTopicCount: REQUIRED_TOPICS.filter((topic) =>
        coveredTopics.has(topic),
      ).length,
      coveredMovementCount: 0,
    },
  };
}

export function getPublicationValidation(
  bundle: CandidateBundle,
  profile: PublicationProfile = 'full',
): PublicationValidationResult {
  return profile === 'authority-core'
    ? validateAuthorityCoreBundle(bundle)
    : validatePublicationBundle(bundle);
}

function sameCountRecord(
  left: Record<string, number>,
  right: Record<string, number>,
) {
  const leftEntries = Object.entries(left).sort(([leftKey], [rightKey]) =>
    compareCodePoints(leftKey, rightKey),
  );
  const rightEntries = Object.entries(right).sort(([leftKey], [rightKey]) =>
    compareCodePoints(leftKey, rightKey),
  );
  return (
    leftEntries.length === rightEntries.length &&
    leftEntries.every(
      ([key, value], index) =>
        rightEntries[index]?.[0] === key && rightEntries[index]?.[1] === value,
    )
  );
}

export function validatePublishedSnapshot(
  snapshot: KnowledgeSnapshot,
): PublicationValidationResult {
  const profile: PublicationProfile = snapshot.manifest.publicationProfile;
  const runtimeValidation =
    profile === 'authority-core'
      ? validateAuthorityCoreBundle(snapshot as unknown as CandidateBundle)
      : validatePublicationBundle(snapshot as unknown as CandidateBundle);
  const recorded = snapshot.manifest.validationSummary;
  const runtime = runtimeValidation.summary;
  const errors = runtimeValidation.errors.filter(
    ({ code }) => code !== 'CREATOR_CANDIDATE_THRESHOLD',
  );

  const runtimeSummaryMatches =
    recorded.authoritativeSourceCount === runtime.authoritativeSourceCount &&
    sameCountRecord(
      recorded.creatorPublishedCounts,
      runtime.creatorPublishedCounts,
    ) &&
    recorded.coveredTopicCount === runtime.coveredTopicCount &&
    recorded.coveredMovementCount === runtime.coveredMovementCount;
  const requiredCreatorIds =
    profile === 'authority-core'
      ? []
      : [...REQUIRED_CREATOR_IDS].sort(compareCodePoints);
  const recordedCreatorIds = Object.keys(recorded.creatorCandidateCounts).sort(
    compareCodePoints,
  );
  const creatorSummaryShapeMatches =
    requiredCreatorIds.length === recordedCreatorIds.length &&
    requiredCreatorIds.every((id, index) => recordedCreatorIds[index] === id);

  if (!runtimeSummaryMatches || !creatorSummaryShapeMatches) {
    errors.push(
      error(
        'PUBLICATION_SUMMARY_MISMATCH',
        'manifest',
        'Recorded publication summary does not match the published snapshot.',
      ),
    );
  }

  for (const creatorId of profile === 'authority-core'
    ? []
    : REQUIRED_CREATOR_IDS) {
    const candidateCount = recorded.creatorCandidateCounts[creatorId] ?? 0;
    if (candidateCount < PUBLICATION_THRESHOLDS.creatorCandidatesPerCreator) {
      errors.push(
        error(
          'CREATOR_CANDIDATE_THRESHOLD',
          creatorId,
          `Creator had ${candidateCount} eligible candidates at publication; ${PUBLICATION_THRESHOLDS.creatorCandidatesPerCreator} are required.`,
        ),
      );
    }
  }

  return { errors: sortErrors(errors), summary: recorded };
}
