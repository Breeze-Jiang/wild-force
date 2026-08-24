import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { candidateBundleSchema, creatorSupplementSchema } from '@wild-force/contracts/knowledge';
import { stableJson } from '@wild-force/knowledge/fingerprint';
import { resolveKnowledgePaths } from '@wild-force/knowledge/paths';
import {
  CliOperationalError, assertCandidateGraph, executeCli, loadCombinedCandidateBundle,
  mergeCandidateBundles, parseExactArgs, readStrictJson, relativePortable,
  requireStringFlag, resolveInsideRoot, resolveRepositoryRoot, writeJsonAtomic, writeJsonOutput,
} from './knowledge-cli-lib.mjs';

const usage = 'Usage: knowledge:creator-supplement-draft --input <json> --repository-root <path>';

function latestDecisionFor(reviews, id) {
  return reviews.filter(({ affectedIds }) => affectedIds.includes(id))
    .sort((left, right) => Date.parse(right.occurredAt) - Date.parse(left.occurredAt))[0];
}

await executeCli(async (argv) => {
  const parsed = parseExactArgs(argv, { '--input': 'value', '--repository-root': 'value' }, usage);
  const repositoryRoot = resolveRepositoryRoot(requireStringFlag(parsed, '--repository-root', usage));
  const inputPath = await resolveInsideRoot(repositoryRoot, requireStringFlag(parsed, '--input', usage), usage);
  const draft = await readStrictJson(inputPath, (value) => creatorSupplementSchema.parse(value), 'Creator supplement draft is missing or invalid.');
  if (draft.publicationState !== 'candidate') throw new CliOperationalError('Creator supplement intake accepts candidate drafts only.');

  const bundle = await loadCombinedCandidateBundle(repositoryRoot);
  const work = bundle.contentItems.find(({ id }) => id === draft.creatorWorkId);
  if (!work || work.contentKind !== 'creator-work' || work.origin.kind !== 'creator') throw new CliOperationalError('Creator supplement must reference a known creator work.');
  if (work.origin.creatorId !== draft.creatorId || work.originalUrl !== draft.originalUrl || work.availability !== 'available' || work.commercialContent || work.risk !== 'ordinary') {
    throw new CliOperationalError('Creator supplement does not match an eligible creator work.');
  }
  const decision = latestDecisionFor(bundle.reviews, work.id);
  if (!decision || !['approve', 'restrict'].includes(decision.action)) throw new CliOperationalError('Creator supplement requires the latest approved or restricted human decision.');
  if (decision.action === 'restrict' && draft.restrictionNotes.length === 0) throw new CliOperationalError('Restricted creator supplements require restriction notes.');
  if (Date.parse(draft.lastCheckedAt) < Date.parse(decision.occurredAt)) throw new CliOperationalError('Creator supplement verification must not predate the latest human decision.');

  const mappings = JSON.parse(await readFile(path.join(repositoryRoot, 'content', 'knowledge', 'candidates', 'creator-review-mappings.json'), 'utf8'));
  const mapping = Array.isArray(mappings) ? mappings.find(({ contentId }) => contentId === work.id) : undefined;
  if (!mapping || !Array.isArray(mapping.suggestedTopics) || draft.topicIds.some((topic) => !mapping.suggestedTopics.includes(topic))) {
    throw new CliOperationalError('Creator supplement topic is outside the reviewed mapping scope.');
  }

  const existing = (bundle.creatorSupplements ?? []).find(({ id }) => id === draft.id);
  if (existing) {
    if (stableJson(existing) !== stableJson(draft)) throw new CliOperationalError('Creator supplement ID is already used by different content.');
    writeJsonOutput({ status: 'draft-already-exists', creatorSupplementId: draft.id, publicationChanged: false, answerMediaEnabled: false });
    return;
  }
  const draftBundle = candidateBundleSchema.parse({
    schemaVersion: '1', creators: [], sources: [], contentItems: [], claims: [], evidenceRelations: [],
    actionDemos: [], creatorSupplements: [draft], reviews: [],
  });
  assertCandidateGraph(mergeCandidateBundles([bundle, draftBundle]));
  const { candidatesRoot } = resolveKnowledgePaths(repositoryRoot);
  const destination = await resolveInsideRoot(repositoryRoot, path.join(candidatesRoot, `${draft.id}-bundle.json`), usage);
  await writeJsonAtomic(destination, draftBundle);
  writeJsonOutput({ status: 'draft-created', creatorSupplementId: draft.id, candidateFile: relativePortable(repositoryRoot, destination), publicationChanged: false, answerMediaEnabled: false });
});
