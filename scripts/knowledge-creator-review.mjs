import { createHash } from 'node:crypto';
import {
  appendReviewRecords,
  CliOperationalError,
  executeCli,
  loadCombinedCandidateBundle,
  parseExactArgs,
  requireStringFlag,
  resolveRepositoryRoot,
  writeJsonOutput,
} from './knowledge-cli-lib.mjs';

const usage = 'Usage: knowledge:creator-review --content-id <id> --action approve|restrict|reject --actor <name> --occurred-at <ISO timestamp> --reason <text> [--repository-root <path>]';
const actions = new Set(['approve', 'restrict', 'reject']);

function reviewId(contentId, action, occurredAt) {
  const digest = createHash('sha256').update(`${contentId}\0${action}\0${occurredAt}`).digest('hex').slice(0, 20);
  return `review-creator-${digest}`;
}

await executeCli(async (argv) => {
  const parsed = parseExactArgs(argv, {
    '--content-id': 'value', '--action': 'value', '--actor': 'value',
    '--occurred-at': 'value', '--reason': 'value', '--repository-root': 'value',
  }, usage);
  const repositoryRoot = resolveRepositoryRoot(parsed['--repository-root'] ?? process.cwd());
  const contentId = requireStringFlag(parsed, '--content-id', usage);
  const action = requireStringFlag(parsed, '--action', usage);
  const actor = requireStringFlag(parsed, '--actor', usage).trim();
  const occurredAt = requireStringFlag(parsed, '--occurred-at', usage);
  const reason = requireStringFlag(parsed, '--reason', usage).trim();
  if (!actions.has(action) || actor.length < 2 || reason.length < 10 || !Number.isFinite(Date.parse(occurredAt))) {
    throw new CliOperationalError('Creator review decision is invalid.');
  }
  if (/^(system|automation|bot|agent)$/i.test(actor)) {
    throw new CliOperationalError('Creator review must be recorded by an identified human reviewer.');
  }

  const bundle = await loadCombinedCandidateBundle(repositoryRoot);
  const work = bundle.contentItems.find((item) => item.id === contentId && item.origin.kind === 'creator' && item.contentKind === 'creator-work');
  if (!work) throw new CliOperationalError('Creator work was not found.');
  const id = reviewId(contentId, action, occurredAt);
  if (bundle.reviews.some((review) => review.id === id)) {
    throw new CliOperationalError('Creator review decision already exists.');
  }
  const latest = bundle.reviews
    .filter((review) => review.affectedIds.includes(contentId))
    .map(({ occurredAt: value }) => Date.parse(value))
    .reduce((maximum, value) => Math.max(maximum, value), Number.NEGATIVE_INFINITY);
  if (Date.parse(occurredAt) <= latest) {
    throw new CliOperationalError('Creator review time must be later than the existing decision.');
  }

  await appendReviewRecords(repositoryRoot, [{ id, actor, action, occurredAt, reason, affectedIds: [contentId] }]);
  writeJsonOutput({
    status: 'decision-recorded', id, contentId, action, occurredAt,
    publicationChanged: false, answerMediaEnabled: false,
    nextStep: 'run knowledge:creator-queue and complete the separate controlled publication flow',
  });
});
