import { describe, expect, it } from 'vitest';
import { buildCompleteFixture } from '../../../tests/fixtures/knowledge/build-fixture';
import {
  validateCandidateBundle,
  validatePublicationBundle,
} from './validate';

function codes(result: ReturnType<typeof validatePublicationBundle>) {
  return result.errors.map(({ code }) => code);
}

function firstCreatorCandidate(bundle: ReturnType<typeof buildCompleteFixture>) {
  return bundle.contentItems.find(
    (item) =>
      item.origin.kind === 'creator' && item.reviewState === 'candidate',
  )!;
}

function firstAuthoritativeClaim(
  bundle: ReturnType<typeof buildCompleteFixture>,
) {
  return bundle.claims.find(({ id }) => id.startsWith('claim-synthetic-'))!;
}

function authorityRelationsFor(
  bundle: ReturnType<typeof buildCompleteFixture>,
  claimId: string,
) {
  return bundle.evidenceRelations.filter(
    (relation) =>
      relation.claimId === claimId &&
      (relation.evidenceTier === 'A' || relation.evidenceTier === 'B'),
  );
}

describe('candidate knowledge cross-reference validation', () => {
  it('accepts the complete synthetic candidate graph', () => {
    expect(validateCandidateBundle(buildCompleteFixture())).toEqual([]);
  });

  it('reports duplicate ids and dangling relations deterministically', () => {
    const bundle = buildCompleteFixture();
    const firstSource = bundle.sources[0]!;
    bundle.sources.push(firstSource);
    bundle.evidenceRelations[0] = {
      ...bundle.evidenceRelations[0]!,
      contentItemId: 'content-does-not-exist',
    };

    expect(validateCandidateBundle(bundle)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'DUPLICATE_ID' }),
        expect.objectContaining({ code: 'DANGLING_REFERENCE' }),
      ]),
    );
  });

  it('rejects a relation whose declared tier differs from its origin', () => {
    const bundle = buildCompleteFixture();
    const creatorRelation = bundle.evidenceRelations.find(
      ({ evidenceTier }) => evidenceTier === 'C',
    )!;
    creatorRelation.evidenceTier = 'A';

    expect(validateCandidateBundle(bundle)).toContainEqual(
      expect.objectContaining({ code: 'EVIDENCE_TIER_MISMATCH' }),
    );
  });
});

describe('publication knowledge gates', () => {
  it('accepts the complete synthetic publication fixture and reports counts', () => {
    const result = validatePublicationBundle(buildCompleteFixture());
    expect(result.errors).toEqual([]);
    expect(result.summary).toMatchObject({
      authoritativeSourceCount: 25,
      coveredTopicCount: 13,
      coveredMovementCount: 7,
      creatorCandidateCounts: {
        'creator-douyin-kaishengwang': 20,
        'creator-douyin-tanchengyi': 20,
      },
      creatorPublishedCounts: {
        'creator-douyin-kaishengwang': 10,
        'creator-douyin-tanchengyi': 10,
      },
    });
  });

  it.each([
    ['AUTHORITATIVE_SOURCE_THRESHOLD', (bundle: ReturnType<typeof buildCompleteFixture>) => {
      bundle.sources.pop();
    }],
    ['TOPIC_COVERAGE_MISSING', (bundle: ReturnType<typeof buildCompleteFixture>) => {
      bundle.claims = bundle.claims.filter((claim) => claim.topic !== 'supplements');
    }],
    ['MOVEMENT_DEMO_MISSING', (bundle: ReturnType<typeof buildCompleteFixture>) => {
      bundle.actionDemos = bundle.actionDemos.filter((demo) => demo.movementId !== 'squat');
    }],
    ['CREATOR_CANDIDATE_THRESHOLD', (bundle: ReturnType<typeof buildCompleteFixture>) => {
      const creatorId = bundle.creators[0]!.id;
      const work = bundle.contentItems.findLast(
        (item) => item.origin.kind === 'creator' && item.origin.creatorId === creatorId,
      )!;
      bundle.contentItems = bundle.contentItems.filter((item) => item.id !== work.id);
    }],
    ['CREATOR_PUBLISHED_THRESHOLD', (bundle: ReturnType<typeof buildCompleteFixture>) => {
      const creatorId = bundle.creators[0]!.id;
      const work = bundle.contentItems.find(
        (item) =>
          item.origin.kind === 'creator' &&
          item.origin.creatorId === creatorId &&
          item.reviewState === 'published',
      )!;
      work.reviewState = 'reviewed';
    }],
    ['MEDICAL_CONTENT_FORBIDDEN', (bundle: ReturnType<typeof buildCompleteFixture>) => {
      bundle.contentItems[0]!.risk = 'medical-high-risk';
    }],
    ['COMMERCIAL_CONTENT_FORBIDDEN', (bundle: ReturnType<typeof buildCompleteFixture>) => {
      bundle.contentItems[0]!.commercialContent = true;
    }],
    ['UNAVAILABLE_CONTENT_FORBIDDEN', (bundle: ReturnType<typeof buildCompleteFixture>) => {
      bundle.contentItems[0]!.availability = 'unavailable';
    }],
    ['REVIEW_MISSING', (bundle: ReturnType<typeof buildCompleteFixture>) => {
      bundle.reviews = [];
    }],
  ] as const)('reports %s', (expectedCode, mutate) => {
    const bundle = buildCompleteFixture();
    mutate(bundle);
    expect(codes(validatePublicationBundle(bundle))).toContain(expectedCode);
  });

  it('rejects published records that reference unpublished creator work', () => {
    const bundle = buildCompleteFixture();
    const creatorWork = bundle.contentItems.find(
      (item) =>
        item.origin.kind === 'creator' && item.reviewState === 'published',
    )!;
    creatorWork.reviewState = 'reviewed';

    expect(codes(validatePublicationBundle(bundle))).toContain(
      'UNPUBLISHED_RECORD',
    );
  });

  it('requires creator admission and independent authoritative evidence', () => {
    const bundle = buildCompleteFixture();
    const creator = bundle.creators[0]!;
    bundle.creators[0] = {
      id: creator.id,
      platform: 'douyin',
      displayedName: creator.displayedName,
      displayedPlatformId: creator.displayedPlatformId,
      professionalReferences: [],
      reviewedTopicScopes: [],
      admissionState: 'candidate',
      restrictionReasons: [],
      commercialSeparation: 'unknown',
      sampleAuditWorkIds: [],
    };
    const creatorClaim = bundle.claims.find((claim) =>
      bundle.evidenceRelations.some(
        (relation) =>
          relation.claimId === claim.id && relation.evidenceTier === 'C',
      ),
    )!;
    bundle.evidenceRelations = bundle.evidenceRelations.filter(
      (relation) =>
        relation.claimId !== creatorClaim.id || relation.evidenceTier === 'C',
    );

    const resultCodes = codes(validatePublicationBundle(bundle));
    expect(resultCodes).toContain('CREATOR_NOT_ADMITTED');
    expect(resultCodes).toContain('CREATOR_EVIDENCE_MISSING');
  });

  it('reports an admitted source that no reviewed claim uses', () => {
    const bundle = buildCompleteFixture();
    const unusedSource = bundle.sources.at(-1)!;
    const contentId = bundle.contentItems.find(
      (item) => item.origin.kind === 'source' && item.origin.sourceId === unusedSource.id,
    )!.id;
    bundle.evidenceRelations = bundle.evidenceRelations.filter(
      (relation) => relation.contentItemId !== contentId,
    );

    expect(codes(validatePublicationBundle(bundle))).toContain(
      'AUTHORITATIVE_SOURCE_UNUSED',
    );
  });

  it.each(['originalUrl', 'contentFingerprint'] as const)(
    'rejects admitted sources with a duplicate %s',
    (field) => {
      const bundle = buildCompleteFixture();
      bundle.sources[1]![field] = bundle.sources[0]![field];

      expect(codes(validatePublicationBundle(bundle))).toContain(
        'DUPLICATE_SOURCE_IDENTITY',
      );
    },
  );

  it.each([
    [
      'commercial creator work',
      (work: ReturnType<typeof firstCreatorCandidate>) => {
        work.commercialContent = true;
      },
    ],
    [
      'medical creator work',
      (work: ReturnType<typeof firstCreatorCandidate>) => {
        work.risk = 'medical-high-risk';
      },
    ],
  ] as const)(
    'does not count %s toward the creator candidate threshold',
    (_, mutate) => {
      const bundle = buildCompleteFixture();
      mutate(firstCreatorCandidate(bundle));

      expect(codes(validatePublicationBundle(bundle))).toContain(
        'CREATOR_CANDIDATE_THRESHOLD',
      );
    },
  );

  it('rejects an action demo whose URL differs from the reviewed work', () => {
    const bundle = buildCompleteFixture();
    bundle.actionDemos[0]!.originalUrl = 'https://example.test/douyin/mismatch';

    expect(codes(validatePublicationBundle(bundle))).toContain(
      'ACTION_DEMO_MISMATCH',
    );
  });

  it('reports a dangling action work without throwing', () => {
    const bundle = buildCompleteFixture();
    bundle.actionDemos[0]!.creatorWorkId = 'content-does-not-exist';

    const result = validatePublicationBundle(bundle);
    expect(codes(result)).toEqual(
      expect.arrayContaining([
        'DANGLING_REFERENCE',
        'UNPUBLISHED_RECORD',
        'ACTION_DEMO_MISMATCH',
      ]),
    );
  });

  it('rejects an action demo without a matching creator movement claim', () => {
    const bundle = buildCompleteFixture();
    const demo = bundle.actionDemos[0]!;
    const creatorRelation = bundle.evidenceRelations.find(
      (relation) =>
        relation.contentItemId === demo.creatorWorkId &&
        relation.relation === 'demonstrates',
    )!;
    creatorRelation.relation = 'supports';

    expect(codes(validatePublicationBundle(bundle))).toContain(
      'ACTION_DEMO_MISMATCH',
    );
  });

  it('uses the latest review action for publication approval', () => {
    const bundle = buildCompleteFixture();
    const claim = firstAuthoritativeClaim(bundle);
    bundle.reviews.push({
      id: 'review-synthetic-latest-reject',
      actor: 'domain-reviewer',
      action: 'reject',
      occurredAt: '2026-08-07T00:00:00.000+00:00',
      reason: 'Later human review rejected this record.',
      affectedIds: [claim.id],
    });

    expect(validatePublicationBundle(bundle).errors).toContainEqual(
      expect.objectContaining({ code: 'REVIEW_MISSING', recordId: claim.id }),
    );
  });

  it.each(['append', 'prepend'] as const)(
    'rejects same-time review ambiguity regardless of %s order',
    (order) => {
      const bundle = buildCompleteFixture();
      const claim = firstAuthoritativeClaim(bundle);
      const conflictingReview = {
        id: 'review-synthetic-same-time-reject',
        actor: 'domain-reviewer',
        action: 'reject' as const,
        occurredAt: '2026-08-06T00:00:00.000+00:00',
        reason: 'A same-time review cannot establish latest state.',
        affectedIds: [claim.id],
      };
      if (order === 'append') bundle.reviews.push(conflictingReview);
      else bundle.reviews.unshift(conflictingReview);

      expect(validatePublicationBundle(bundle).errors).toContainEqual(
        expect.objectContaining({
          code: 'REVIEW_ORDER_AMBIGUOUS',
          recordId: claim.id,
        }),
      );
    },
  );

  it('rejects an automated actor disguised inside a reviewer label', () => {
    const bundle = buildCompleteFixture();
    bundle.reviews[0]!.actor = 'human-ai-agent';

    expect(codes(validatePublicationBundle(bundle))).toContain(
      'INVALID_REVIEW_ACTOR',
    );
  });

  it('rejects a machine-review label that avoids an explicit AI token', () => {
    const bundle = buildCompleteFixture();
    bundle.reviews[0]!.actor = 'automation-reviewer';

    const result = validatePublicationBundle(bundle);
    expect(codes(result)).toContain('INVALID_REVIEW_ACTOR');
    expect(codes(result)).toContain('REVIEW_MISSING');
  });

  it('requires the single-guideline rationale in the claim latest review', () => {
    const bundle = buildCompleteFixture();
    const claim = firstAuthoritativeClaim(bundle);
    authorityRelationsFor(bundle, claim.id)[1]!.relation = 'conflicts';
    claim.singleSourceRationale = 'Current guideline exception rationale.';

    expect(codes(validatePublicationBundle(bundle))).toContain(
      'CLAIM_EVIDENCE_MISSING',
    );
  });

  it('accepts a single guideline only when the latest approval records its rationale', () => {
    const bundle = buildCompleteFixture();
    const claim = firstAuthoritativeClaim(bundle);
    authorityRelationsFor(bundle, claim.id)[1]!.relation = 'conflicts';
    claim.singleSourceRationale = 'Current guideline exception rationale.';
    bundle.reviews.push({
      id: 'review-synthetic-single-guideline',
      actor: 'domain-reviewer',
      action: 'approve',
      occurredAt: '2026-08-07T00:00:00.000+00:00',
      reason:
        'Approved: Current guideline exception rationale. Scope remains restricted.',
      affectedIds: [claim.id],
    });

    expect(validatePublicationBundle(bundle).errors).not.toContainEqual(
      expect.objectContaining({
        code: 'CLAIM_EVIDENCE_MISSING',
        recordId: claim.id,
      }),
    );
  });

  it('does not count a claim without valid evidence toward topic coverage', () => {
    const bundle = buildCompleteFixture();
    const claim = bundle.claims.find(
      ({ topic }) => topic === 'supplements',
    )!;
    authorityRelationsFor(bundle, claim.id)[1]!.relation = 'conflicts';

    const result = validatePublicationBundle(bundle);
    expect(result.errors).toContainEqual(
      expect.objectContaining({
        code: 'TOPIC_COVERAGE_MISSING',
        recordId: claim.topic,
      }),
    );
    expect(result.summary.coveredTopicCount).toBe(12);
  });

  it('does not count an invalid action demo toward movement coverage', () => {
    const bundle = buildCompleteFixture();
    bundle.actionDemos[0]!.originalUrl = 'https://example.test/douyin/mismatch';

    const result = validatePublicationBundle(bundle);
    expect(codes(result)).toContain('ACTION_DEMO_MISMATCH');
    expect(result.summary.coveredMovementCount).toBe(6);
  });
});
