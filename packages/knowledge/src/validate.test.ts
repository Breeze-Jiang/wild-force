import { describe, expect, it } from 'vitest';
import { buildCompleteFixture } from '../../../tests/fixtures/knowledge/build-fixture';
import {
  validateCandidateBundle,
  validatePublicationBundle,
} from './validate';

function codes(result: ReturnType<typeof validatePublicationBundle>) {
  return result.errors.map(({ code }) => code);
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
});
