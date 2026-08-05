import {
  PUBLICATION_THRESHOLDS,
  REQUIRED_CREATOR_IDS,
} from '@wild-force/knowledge/validate';
import {
  assertCandidateGraph,
  compareCodePoints,
  executeCli,
  loadCombinedCandidateBundle,
  parseExactArgs,
  resolveRepositoryRoot,
  writeJsonOutput,
} from './knowledge-cli-lib.mjs';

const usage = 'Usage: knowledge:deficit';

await executeCli(async (argv) => {
  parseExactArgs(argv, {}, usage);
  const bundle = await loadCombinedCandidateBundle(resolveRepositoryRoot());
  assertCandidateGraph(bundle);
  const creators = [...REQUIRED_CREATOR_IDS]
    .sort(compareCodePoints)
    .map((creatorId) => {
      const works = bundle.contentItems.filter(
        (item) =>
          item.origin.kind === 'creator' &&
          item.origin.creatorId === creatorId &&
          item.availability === 'available' &&
          item.commercialContent === false &&
          item.risk === 'ordinary' &&
          !['rejected', 'retired'].includes(item.reviewState),
      );
      const candidateCount = works.length;
      const publishedCount = works.filter(
        ({ reviewState }) => reviewState === 'published',
      ).length;
      return {
        creatorId,
        candidateCount,
        publishedCount,
        candidateLinksRequired: Math.max(
          0,
          PUBLICATION_THRESHOLDS.creatorCandidatesPerCreator - candidateCount,
        ),
        publishedWorksRequired: Math.max(
          0,
          PUBLICATION_THRESHOLDS.creatorPublishedPerCreator - publishedCount,
        ),
      };
    });
  const complete = creators.every(
    ({ candidateLinksRequired, publishedWorksRequired }) =>
      candidateLinksRequired === 0 && publishedWorksRequired === 0,
  );
  writeJsonOutput({ status: complete ? 'complete' : 'incomplete', creators });
  if (!complete) process.exitCode = 1;
});
