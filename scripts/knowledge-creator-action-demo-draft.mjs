import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { actionDemoSchema, candidateBundleSchema } from '@wild-force/contracts/knowledge';
import { stableJson } from '@wild-force/knowledge/fingerprint';
import { resolveKnowledgePaths } from '@wild-force/knowledge/paths';
import {
  CliOperationalError,
  assertCandidateGraph,
  executeCli,
  loadCombinedCandidateBundle,
  mergeCandidateBundles,
  parseExactArgs,
  readStrictJson,
  relativePortable,
  requireStringFlag,
  resolveInsideRoot,
  resolveRepositoryRoot,
  writeJsonAtomic,
  writeJsonOutput,
} from './knowledge-cli-lib.mjs';

const usage = 'Usage: knowledge:creator-action-demo-draft --input <json> --repository-root <path>';

function latestDecisionFor(reviews, contentId) {
  return reviews
    .filter(({ affectedIds }) => affectedIds.includes(contentId))
    .sort((left, right) => Date.parse(right.occurredAt) - Date.parse(left.occurredAt))[0];
}

await executeCli(async (argv) => {
  const parsed = parseExactArgs(argv, { '--input': 'value', '--repository-root': 'value' }, usage);
  const repositoryRoot = resolveRepositoryRoot(requireStringFlag(parsed, '--repository-root', usage));
  const inputPath = await resolveInsideRoot(repositoryRoot, requireStringFlag(parsed, '--input', usage), usage);
  const draft = await readStrictJson(inputPath, (value) => actionDemoSchema.parse(value), 'Action demo draft is missing or invalid.');
  if (draft.publicationState !== 'candidate' || draft.playbackMode !== 'external-original' || draft.availability !== 'available') {
    throw new CliOperationalError('Action demo intake only accepts available external-original candidate drafts.');
  }

  const bundle = await loadCombinedCandidateBundle(repositoryRoot);
  const work = bundle.contentItems.find(({ id }) => id === draft.creatorWorkId);
  if (!work || work.contentKind !== 'creator-work' || work.origin.kind !== 'creator') {
    throw new CliOperationalError('Action demo draft must reference a known creator work.');
  }
  if (work.origin.creatorId !== draft.creatorId || work.originalUrl !== draft.originalUrl || work.availability !== 'available' || work.commercialContent || work.risk !== 'ordinary') {
    throw new CliOperationalError('Action demo draft does not match the eligible creator work.');
  }
  const decision = latestDecisionFor(bundle.reviews, work.id);
  if (!decision || !['approve', 'restrict'].includes(decision.action)) {
    throw new CliOperationalError('Action demo draft requires the latest approved or restricted human decision.');
  }
  if (Date.parse(draft.lastCheckedAt) < Date.parse(decision.occurredAt)) {
    throw new CliOperationalError('Action demo verification must not predate the latest human decision.');
  }

  const mappings = JSON.parse(await readFile(path.join(repositoryRoot, 'content', 'knowledge', 'candidates', 'creator-review-mappings.json'), 'utf8'));
  const mapping = Array.isArray(mappings) ? mappings.find(({ contentId }) => contentId === work.id) : undefined;
  if (!mapping || !Array.isArray(mapping.suggestedMovementIds) || !mapping.suggestedMovementIds.includes(draft.movementId)) {
    throw new CliOperationalError('Action demo movement is outside the reviewed mapping scope.');
  }

  const existing = bundle.actionDemos.find(({ id }) => id === draft.id);
  if (existing) {
    if (stableJson(existing) !== stableJson(draft)) throw new CliOperationalError('Action demo ID is already used by different content.');
    writeJsonOutput({ status: 'draft-already-exists', actionDemoId: draft.id, publicationChanged: false, answerMediaEnabled: false });
    return;
  }

  const draftBundle = candidateBundleSchema.parse({ schemaVersion: '1', creators: [], sources: [], contentItems: [], claims: [], evidenceRelations: [], actionDemos: [draft], reviews: [] });
  assertCandidateGraph(mergeCandidateBundles([bundle, draftBundle]));
  const { candidatesRoot } = resolveKnowledgePaths(repositoryRoot);
  const destination = await resolveInsideRoot(repositoryRoot, path.join(candidatesRoot, `${draft.id}-bundle.json`), usage);
  await writeJsonAtomic(destination, draftBundle);
  writeJsonOutput({
    status: 'draft-created', actionDemoId: draft.id,
    candidateFile: relativePortable(repositoryRoot, destination), publicationChanged: false, answerMediaEnabled: false,
  });
});
