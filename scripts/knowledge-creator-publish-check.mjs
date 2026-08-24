import { readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  compareCodePoints,
  executeCli,
  loadCombinedCandidateBundle,
  parseExactArgs,
  resolveRepositoryRoot,
  writeJsonOutput,
} from './knowledge-cli-lib.mjs';

const usage = 'Usage: knowledge:creator-publish-check [--repository-root <path>] [--content-id <id>]';

function latestDecisions(reviews) {
  const latest = new Map();
  for (const review of reviews) for (const id of review.affectedIds) {
    const previous = latest.get(id);
    if (!previous || Date.parse(review.occurredAt) > Date.parse(previous.occurredAt)) latest.set(id, review);
  }
  return latest;
}

await executeCli(async (argv) => {
  const parsed = parseExactArgs(argv, { '--repository-root': 'value', '--content-id': 'value' }, usage);
  const repositoryRoot = resolveRepositoryRoot(parsed['--repository-root'] ?? process.cwd());
  const bundle = await loadCombinedCandidateBundle(repositoryRoot);
  const mappings = JSON.parse(await readFile(path.join(repositoryRoot, 'content', 'knowledge', 'candidates', 'creator-review-mappings.json'), 'utf8'));
  if (!Array.isArray(mappings)) throw new Error('Creator review mappings are invalid.');
  const mappingById = new Map(mappings.map((mapping) => [mapping.contentId, mapping]));
  const creators = new Map(bundle.creators.map((creator) => [creator.id, creator]));
  const demosByWork = new Map();
  for (const demo of bundle.actionDemos) {
    const demos = demosByWork.get(demo.creatorWorkId) ?? [];
    demos.push(demo);
    demosByWork.set(demo.creatorWorkId, demos);
  }
  const decisions = latestDecisions(bundle.reviews);
  const works = bundle.contentItems
    .filter((item) => item.origin.kind === 'creator' && item.contentKind === 'creator-work')
    .filter((item) => !parsed['--content-id'] || item.id === parsed['--content-id'])
    .sort((a, b) => compareCodePoints(a.id, b.id));
  const items = works.map((work) => {
    const creator = creators.get(work.origin.creatorId);
    if (!creator) throw new Error('Creator work references an unknown creator.');
    const decision = decisions.get(work.id);
    const blockers = [];
    if (!['admitted', 'restricted'].includes(creator.admissionState)) blockers.push('creator-not-admitted');
    if (creator.reviewedTopicScopes.length === 0) blockers.push('creator-scope-unreviewed');
    if (creator.commercialSeparation !== 'clear') blockers.push('creator-commercial-separation-unclear');
    if (work.reviewState !== 'published') blockers.push('work-not-published');
    if (work.availability !== 'available') blockers.push('work-unavailable');
    if (work.commercialContent) blockers.push('commercial-content');
    if (work.risk !== 'ordinary') blockers.push('risk-not-ordinary');
    if (!mappingById.has(work.id)) blockers.push('creator-mapping-missing');
    if (!decision) blockers.push('human-decision-missing');
    else if (decision.action === 'reject') blockers.push('latest-decision-reject');
    const demos = demosByWork.get(work.id) ?? [];
    if (demos.length === 0) blockers.push('action-demo-not-created');
    else if (!demos.some(({ publicationState }) => publicationState === 'published')) blockers.push('action-demo-not-published');
    return {
      contentId: work.id,
      creatorId: creator.id,
      title: work.title,
      latestDecision: decision ? { action: decision.action, actor: decision.actor, occurredAt: decision.occurredAt } : null,
      blockers,
      readyForPublication: blockers.length === 0,
      automaticPublication: false,
    };
  });
  writeJsonOutput({
    status: items.length > 0 && items.every(({ readyForPublication }) => readyForPublication) ? 'ready-for-manual-publication' : 'not-ready',
    automaticPublication: false,
    candidateMutation: false,
    summary: { workCount: items.length, readyCount: items.filter(({ readyForPublication }) => readyForPublication).length, blockedCount: items.filter(({ readyForPublication }) => !readyForPublication).length },
    items,
  });
});
