import path from 'node:path';
import { candidateBundleSchema } from '@wild-force/contracts/knowledge';
import { resolveKnowledgePaths } from '@wild-force/knowledge/paths';
import {
  appendReviewRecords,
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

const usage =
  'Usage: knowledge:import -- --input <json> --repository-root <path>';

await executeCli(async (argv) => {
  const parsed = parseExactArgs(
    argv,
    { '--input': 'value', '--repository-root': 'value' },
    usage,
  );
  const repositoryRoot = resolveRepositoryRoot(
    requireStringFlag(parsed, '--repository-root', usage),
  );
  const inputPath = await resolveInsideRoot(
    repositoryRoot,
    requireStringFlag(parsed, '--input', usage),
    usage,
  );
  const imported = await readStrictJson(
    inputPath,
    (value) => candidateBundleSchema.parse(value),
    'Candidate import is missing or invalid.',
  );

  const existing = await loadCombinedCandidateBundle(repositoryRoot);
  const prospective = mergeCandidateBundles([existing, imported]);
  assertCandidateGraph(prospective);

  const inputBaseName = path.basename(inputPath);
  const inputStem = inputBaseName.endsWith('.json')
    ? inputBaseName.slice(0, -'.json'.length)
    : inputBaseName;
  const destinationName = `${inputStem.endsWith('-bundle') ? inputStem : `${inputStem}-bundle`}.json`;
  const { candidatesRoot } = resolveKnowledgePaths(repositoryRoot);
  const destinationPath = await resolveInsideRoot(
    repositoryRoot,
    path.join(candidatesRoot, destinationName),
    usage,
  );
  await writeJsonAtomic(destinationPath, { ...imported, reviews: [] });
  await appendReviewRecords(repositoryRoot, imported.reviews);

  writeJsonOutput({
    status: 'imported',
    candidateFile: relativePortable(repositoryRoot, destinationPath),
    reviewRecordsAppended: imported.reviews.length,
  });
});
