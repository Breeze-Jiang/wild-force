import type {
  CandidateBundle,
  ContentItem,
  CreatorRecord,
  EvidenceRelation,
  KnowledgeClaim,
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
  | 'REVIEW_MISSING';

export type KnowledgeValidationError = {
  code: KnowledgeValidationErrorCode;
  recordId: string;
  message: string;
};

export type PublicationValidationSummary = {
  authoritativeSourceCount: number;
  creatorCandidateCounts: Record<string, number>;
  creatorPublishedCounts: Record<string, number>;
  coveredTopicCount: number;
  coveredMovementCount: number;
};

export type PublicationValidationResult = {
  errors: KnowledgeValidationError[];
  summary: PublicationValidationSummary;
};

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
      left.code.localeCompare(right.code) ||
      left.recordId.localeCompare(right.recordId) ||
      left.message.localeCompare(right.message),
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

  for (const review of bundle.reviews) {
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
  const approvedReviewIds = new Set(
    bundle.reviews
      .filter(({ action }) => action === 'approve' || action === 'restrict')
      .flatMap(({ affectedIds }) => affectedIds),
  );

  const creatorCandidateCounts: Record<string, number> = {};
  const creatorPublishedCounts: Record<string, number> = {};
  for (const creatorId of REQUIRED_CREATOR_IDS) {
    const creator = creatorsById.get(creatorId);
    const works = bundle.contentItems.filter(
      (item) =>
        item.origin.kind === 'creator' &&
        item.origin.creatorId === creatorId &&
        item.availability === 'available' &&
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

  for (const claim of claims) {
    if (claim.risk === 'medical-high-risk') {
      errors.push(
        error(
          'MEDICAL_CONTENT_FORBIDDEN',
          claim.id,
          'Medical high-risk claims cannot publish in this slice.',
        ),
      );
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
      }
    }

    const authorityRelations = authorityRelationsForClaim(
      claim,
      claimRelations,
      contentById,
      admittedSourceIds,
    );
    const independentSourceIds = new Set(
      authorityRelations.flatMap((relation) => {
        const content = contentById.get(relation.contentItemId);
        return content?.origin.kind === 'source' ? [content.origin.sourceId] : [];
      }),
    );
    const singleSourceAllowed =
      independentSourceIds.size === 1 &&
      claim.singleSourceRationale !== undefined &&
      [...independentSourceIds].some((sourceId) => {
        const source = sourcesById.get(sourceId);
        return source?.kind === 'guideline' || source?.kind === 'position-stand';
      });
    const hasCreatorRelation = claimRelations.some((relation) => {
      const content = contentById.get(relation.contentItemId);
      return content?.origin.kind === 'creator';
    });
    if (independentSourceIds.size < 2 && !singleSourceAllowed) {
      errors.push(
        error(
          hasCreatorRelation
            ? 'CREATOR_EVIDENCE_MISSING'
            : 'CLAIM_EVIDENCE_MISSING',
          claim.id,
          'Published claim lacks two independent Tier A/B sources or an approved single-guideline rationale.',
        ),
      );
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

  for (const demo of bundle.actionDemos.filter(
    ({ publicationState }) => publicationState === 'published',
  )) {
    const work = contentById.get(demo.creatorWorkId);
    const creator = creatorsById.get(demo.creatorId);
    if (
      work?.reviewState !== 'published' ||
      work.origin.kind !== 'creator' ||
      work.origin.creatorId !== demo.creatorId ||
      !creatorIsPublished(creator)
    ) {
      errors.push(
        error(
          'UNPUBLISHED_RECORD',
          demo.id,
          'Published action demo must reference a published work from an admitted or restricted creator.',
        ),
      );
    }
  }

  const coveredTopics = new Set(claims.map(({ topic }) => topic));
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
      .filter(({ publicationState }) => publicationState === 'published')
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
  ];
  for (const record of recordsRequiringReview) {
    if (!approvedReviewIds.has(record.id)) {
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
