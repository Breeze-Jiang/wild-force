import { loadActiveSnapshot } from '@wild-force/knowledge/load';
import { resolveKnowledgePaths } from '@wild-force/knowledge/paths';
import {
  validatePublicationBundle,
  validatePublishedSnapshot,
} from '@wild-force/knowledge/validate';
import {
  executeCli,
  loadCombinedCandidateBundle,
  parseExactArgs,
  requireExclusiveBooleanFlag,
  resolveInsideRoot,
  resolveRepositoryRoot,
  writeJsonOutput,
} from './knowledge-cli-lib.mjs';

const usage = 'Usage: knowledge:validate -- --candidate|--published';

await executeCli(async (argv) => {
  const parsed = parseExactArgs(
    argv,
    { '--candidate': 'boolean', '--published': 'boolean' },
    usage,
  );
  const selected = requireExclusiveBooleanFlag(
    parsed,
    ['--candidate', '--published'],
    usage,
  );
  const repositoryRoot = resolveRepositoryRoot();

  if (selected === '--candidate') {
    const bundle = await loadCombinedCandidateBundle(repositoryRoot);
    const validation = validatePublicationBundle(bundle);
    writeJsonOutput({ mode: 'candidate', ...validation });
    if (validation.errors.length > 0) process.exitCode = 1;
    return;
  }

  const { publishedRoot: unresolvedPublishedRoot } =
    resolveKnowledgePaths(repositoryRoot);
  const publishedRoot = await resolveInsideRoot(
    repositoryRoot,
    unresolvedPublishedRoot,
    usage,
  );
  const snapshot = await loadActiveSnapshot(publishedRoot);
  const validation = validatePublishedSnapshot(snapshot);
  writeJsonOutput({
    mode: 'published',
    snapshotVersion: snapshot.manifest.version,
    ...validation,
  });
  if (validation.errors.length > 0) process.exitCode = 1;
});
