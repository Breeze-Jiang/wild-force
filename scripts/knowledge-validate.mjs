import { loadActiveSnapshot } from '@wild-force/knowledge/load';
import { resolveKnowledgePaths } from '@wild-force/knowledge/paths';
import {
  getPublicationValidation,
  validatePublishedSnapshot,
} from '@wild-force/knowledge/validate';
import {
  executeCli,
  CliUsageError,
  loadCombinedCandidateBundle,
  parseExactArgs,
  requireExclusiveBooleanFlag,
  resolveInsideRoot,
  resolveRepositoryRoot,
  writeJsonOutput,
} from './knowledge-cli-lib.mjs';

const usage =
  'Usage: knowledge:validate -- --candidate|--published [--profile full|authority-core]';

await executeCli(async (argv) => {
  const parsed = parseExactArgs(
    argv,
    {
      '--candidate': 'boolean',
      '--published': 'boolean',
      '--profile': 'value',
    },
    usage,
  );
  const selected = requireExclusiveBooleanFlag(
    parsed,
    ['--candidate', '--published'],
    usage,
  );
  const repositoryRoot = resolveRepositoryRoot();
  const profile = parsed['--profile'] ?? 'full';
  if (profile !== 'full' && profile !== 'authority-core') {
    throw new CliUsageError(usage);
  }

  if (selected === '--candidate') {
    const bundle = await loadCombinedCandidateBundle(repositoryRoot);
    const validation = getPublicationValidation(bundle, profile);
    writeJsonOutput({ mode: 'candidate', profile, ...validation });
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
    profile: snapshot.manifest.publicationProfile,
    snapshotVersion: snapshot.manifest.version,
    ...validation,
  });
  if (validation.errors.length > 0) process.exitCode = 1;
});
