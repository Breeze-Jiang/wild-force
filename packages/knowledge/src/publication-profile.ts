import type { CandidateBundle } from '@wild-force/contracts/knowledge';

export type PublicationProfile = 'full' | 'authority-core';

export type PublishedProjection = Omit<CandidateBundle, 'reviews'> & {
  reviews: CandidateBundle['reviews'];
};

/** Project only records allowed to reach a runtime snapshot for a profile. */
export function projectBundleForProfile(
  bundle: CandidateBundle,
  profile: PublicationProfile,
): PublishedProjection {
  const creators =
    profile === 'authority-core'
      ? []
      : bundle.creators.filter(
          ({ admissionState }) =>
            admissionState === 'admitted' || admissionState === 'restricted',
        );
  const sources = bundle.sources.filter(
    ({ reviewState }) => reviewState === 'admitted',
  );
  const contentItems = bundle.contentItems.filter(
    (item) =>
      item.reviewState === 'published' &&
      (profile === 'full' || item.origin.kind === 'source'),
  );
  const claims = bundle.claims.filter(
    ({ publicationState }) => publicationState === 'published',
  );
  const publishedClaimIds = new Set(claims.map(({ id }) => id));
  const projectedContentIds = new Set(contentItems.map(({ id }) => id));
  const evidenceRelations = bundle.evidenceRelations.filter(
    (relation) =>
      publishedClaimIds.has(relation.claimId) &&
      projectedContentIds.has(relation.contentItemId),
  );
  const actionDemos =
    profile === 'authority-core'
      ? []
      : bundle.actionDemos.filter(
          ({ publicationState }) => publicationState === 'published',
        );
  const creatorSupplements = profile === 'authority-core' ? [] : (bundle.creatorSupplements ?? []).filter(({ publicationState }) => publicationState === 'published');
  const publishedRecordIds = new Set(
    [
      ...creators,
      ...sources,
      ...contentItems,
      ...claims,
      ...evidenceRelations,
      ...actionDemos,
      ...creatorSupplements,
    ].map(({ id }) => id),
  );
  const mixedScopeReview = bundle.reviews.find((review) => {
    const includesPublished = review.affectedIds.some((id) =>
      publishedRecordIds.has(id),
    );
    const includesUnpublished = review.affectedIds.some(
      (id) => !publishedRecordIds.has(id),
    );
    return includesPublished && includesUnpublished;
  });
  if (mixedScopeReview && profile === 'full') {
    throw new Error(
      `Review ${mixedScopeReview.id} mixes published and unpublished records.`,
    );
  }
  const reviews = bundle.reviews.flatMap((review) => {
    const affectedIds = review.affectedIds.filter((id) =>
      publishedRecordIds.has(id),
    );
    if (affectedIds.length === 0) return [];
    if (profile === 'authority-core') return [{ ...review, affectedIds }];
    return review.affectedIds.length === affectedIds.length ? [review] : [];
  });

  return {
    schemaVersion: bundle.schemaVersion,
    creators,
    sources,
    contentItems,
    claims,
    evidenceRelations,
    actionDemos,
    creatorSupplements,
    reviews,
  };
}
