import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { creatorShareLinksSchema } from '@wild-force/contracts/knowledge';
import { resolveKnowledgePaths } from '@wild-force/knowledge/paths';
import {
  PUBLICATION_THRESHOLDS,
  REQUIRED_CREATOR_IDS,
} from '@wild-force/knowledge/validate';
import {
  assertCandidateGraph,
  CliOperationalError,
  compareCodePoints,
  executeCli,
  loadCombinedCandidateBundle,
  parseExactArgs,
  resolveInsideRoot,
  resolveRepositoryRoot,
  writeJsonOutput,
} from './knowledge-cli-lib.mjs';

const usage = 'Usage: knowledge:deficit';

async function loadCreatorShareLinks(repositoryRoot) {
  const { candidatesRoot } = resolveKnowledgePaths(repositoryRoot);
  const filePath = await resolveInsideRoot(
    repositoryRoot,
    path.join(candidatesRoot, 'creator-share-links.json'),
    usage,
  );
  try {
    return creatorShareLinksSchema.parse(
      JSON.parse(await readFile(filePath, 'utf8')),
    );
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return [];
    }
    throw new CliOperationalError(
      'Creator share links are missing or invalid.',
      { cause: error },
    );
  }
}

await executeCli(async (argv) => {
  parseExactArgs(argv, {}, usage);
  const repositoryRoot = resolveRepositoryRoot();
  const [bundle, shareLinks] = await Promise.all([
    loadCombinedCandidateBundle(repositoryRoot),
    loadCreatorShareLinks(repositoryRoot),
  ]);
  assertCandidateGraph(bundle);
  const creatorIds = new Set(bundle.creators.map(({ id }) => id));
  const shareUrls = new Set();
  const shareUrlsByCreator = new Map();
  for (const link of shareLinks) {
    if (
      !creatorIds.has(link.creatorId) ||
      shareUrls.has(link.publicShareUrl)
    ) {
      throw new CliOperationalError(
        'Creator share links are missing or invalid.',
      );
    }
    shareUrls.add(link.publicShareUrl);
    const creatorUrls = shareUrlsByCreator.get(link.creatorId) ?? new Set();
    creatorUrls.add(link.publicShareUrl);
    shareUrlsByCreator.set(link.creatorId, creatorUrls);
  }
  const creators = [...REQUIRED_CREATOR_IDS]
    .sort(compareCodePoints)
    .map((creatorId) => {
      const works = bundle.contentItems.filter(
        (item) =>
          item.origin.kind === 'creator' &&
          item.origin.creatorId === creatorId &&
          shareUrlsByCreator.get(creatorId)?.has(item.originalUrl) === true &&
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
