import {
  compareCodePoints,
  executeCli,
  loadCombinedCandidateBundle,
  parseExactArgs,
  requireStringFlag,
  resolveRepositoryRoot,
  writeJsonOutput,
} from './knowledge-cli-lib.mjs';

const usage = 'Usage: knowledge:update-plan --as-of YYYY-MM-DD';
const REVIEW_INTERVAL_DAYS = 180;
const REQUIRED_TOPICS = [
  'training-frequency',
  'training-volume',
  'exercise-learning',
  'recovery',
  'sleep',
  'fat-loss',
  'muscle-gain',
  'protein',
  'supplements',
];

function parseAsOf(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error('as-of must use YYYY-MM-DD.');
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== value) {
    throw new Error('as-of must be a valid calendar date.');
  }
  return date;
}

function addDays(value, days) {
  const date = new Date(value);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

await executeCli(async (argv) => {
  const parsed = parseExactArgs(argv, { '--as-of': 'value' }, usage);
  const asOfText = requireStringFlag(parsed, '--as-of', usage);
  const asOf = parseAsOf(asOfText);
  const bundle = await loadCombinedCandidateBundle(resolveRepositoryRoot());
  const sources = bundle.sources
    .map((source) => ({
      sourceId: source.id,
      reviewState: source.reviewState,
      lastVerifiedAt: source.lastVerifiedAt.slice(0, 10),
      nextReviewAt: addDays(source.lastVerifiedAt, REVIEW_INTERVAL_DAYS),
    }))
    .sort((left, right) => compareCodePoints(left.sourceId, right.sourceId));
  const staleSources = sources.filter(({ nextReviewAt }) => nextReviewAt <= asOfText);
  const knownTopics = new Set(bundle.claims.map(({ topic }) => topic));
  const missingTopics = REQUIRED_TOPICS.filter((topic) => !knownTopics.has(topic));
  const pendingClaimIds = bundle.claims
    .filter(({ reviewerDecision }) => reviewerDecision === 'pending')
    .map(({ id }) => id)
    .sort(compareCodePoints);
  const reviewedUnpublishedClaimIds = bundle.claims
    .filter(({ publicationState, reviewerDecision }) => publicationState !== 'published' && reviewerDecision !== 'pending')
    .map(({ id }) => id)
    .sort(compareCodePoints);

  writeJsonOutput({
    status: 'review-required',
    asOf: asOf.toISOString().slice(0, 10),
    policy: {
      reviewIntervalDays: REVIEW_INTERVAL_DAYS,
      automaticPublication: false,
      requiredAction: '人工审核后执行受控导入、校验和发布',
    },
    summary: {
      sourceCount: sources.length,
      staleSourceCount: staleSources.length,
      pendingClaimCount: pendingClaimIds.length,
      reviewedUnpublishedClaimCount: reviewedUnpublishedClaimIds.length,
      missingTopicCount: missingTopics.length,
    },
    staleSources,
    missingTopics,
    pendingClaimIds,
    reviewedUnpublishedClaimIds,
  });
});
