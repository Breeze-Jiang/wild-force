import {
  compareCodePoints,
  executeCli,
  loadCombinedCandidateBundle,
  parseExactArgs,
  resolveRepositoryRoot,
  writeJsonOutput,
} from './knowledge-cli-lib.mjs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const usage = 'Usage: knowledge:creator-queue [--repository-root <path>]';

function blockersFor(creator, work, hasActionDemo) {
  const blockers = [];
  if (!['admitted', 'restricted'].includes(creator.admissionState)) blockers.push('creator-not-admitted');
  if (creator.reviewedTopicScopes.length === 0) blockers.push('creator-scope-unreviewed');
  if (creator.commercialSeparation !== 'clear') blockers.push('creator-commercial-separation-unclear');
  if (work.reviewState !== 'published') blockers.push('work-not-published');
  if (work.availability !== 'available') blockers.push('work-unavailable');
  if (work.commercialContent) blockers.push('commercial-content');
  if (work.risk !== 'ordinary') blockers.push('risk-not-ordinary');
  if (!hasActionDemo) blockers.push('action-demo-missing');
  return blockers;
}

await executeCli(async (argv) => {
  const parsed = parseExactArgs(argv, { '--repository-root': 'value' }, usage);
  const repositoryRoot = resolveRepositoryRoot(parsed['--repository-root'] ?? process.cwd());
  const bundle = await loadCombinedCandidateBundle(repositoryRoot);
  const mappings = JSON.parse(await readFile(path.join(repositoryRoot, 'content', 'knowledge', 'candidates', 'creator-review-mappings.json'), 'utf8'));
  if (!Array.isArray(mappings)) throw new Error('Creator review mappings are invalid.');
  const mappingByContentId = new Map(mappings.map((mapping) => [mapping.contentId, mapping]));
  const latestDecisions = new Map();
  for (const review of bundle.reviews) {
    for (const affectedId of review.affectedIds) {
      const existing = latestDecisions.get(affectedId);
      if (!existing || Date.parse(review.occurredAt) > Date.parse(existing.occurredAt)) latestDecisions.set(affectedId, review);
    }
  }
  const creators = new Map(bundle.creators.map((creator) => [creator.id, creator]));
  const actionDemoWorkIds = new Set(bundle.actionDemos.map(({ creatorWorkId }) => creatorWorkId));
  const items = bundle.contentItems
    .filter(({ origin, contentKind }) => origin.kind === 'creator' && contentKind === 'creator-work')
    .sort((left, right) => compareCodePoints(left.id, right.id))
    .map((work) => {
      const creator = creators.get(work.origin.creatorId);
      if (!creator) throw new Error('Creator work references an unknown creator.');
      const blockers = blockersFor(creator, work, actionDemoWorkIds.has(work.id));
      const latestDecision = latestDecisions.get(work.id);
      if (latestDecision?.action === 'reject') blockers.push('latest-decision-reject');
      const mapping = mappingByContentId.get(work.id);
      if (!mapping || mapping.draftStatus !== 'unreviewed') throw new Error('Creator review mapping is missing or already published.');
      return {
        contentId: work.id,
        creatorId: creator.id,
        creatorName: creator.displayedName,
        title: work.title,
        originalUrl: work.originalUrl,
        summaryZh: work.summaryZh,
        reviewState: work.reviewState,
        risk: work.risk,
        commercialContent: work.commercialContent,
        eligibleForAnswerMedia: blockers.length === 0,
        blockers,
        mapping,
        ...(latestDecision ? { latestDecision: { action: latestDecision.action, actor: latestDecision.actor, occurredAt: latestDecision.occurredAt, reason: latestDecision.reason } } : { latestDecision: null }),
        requiredChecks: [
          'verify-original-work-and-author',
          'review-full-video-not-caption-only',
          'compare-claims-with-authority-core',
          'confirm-commercial-and-risk-labels',
          'record-human-decision',
        ],
      };
    });

  writeJsonOutput({
    status: items.some(({ eligibleForAnswerMedia }) => eligibleForAnswerMedia) ? 'partially-ready' : 'review-required',
    automaticPublication: false,
    summary: {
      candidateWorkCount: items.length,
      eligibleWorkCount: items.filter(({ eligibleForAnswerMedia }) => eligibleForAnswerMedia).length,
      blockedWorkCount: items.filter(({ eligibleForAnswerMedia }) => !eligibleForAnswerMedia).length,
    },
    items,
  });
});
