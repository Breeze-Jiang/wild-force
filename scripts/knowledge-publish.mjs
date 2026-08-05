import { publishSnapshot } from '@wild-force/knowledge/publish';
import { resolveKnowledgePaths } from '@wild-force/knowledge/paths';
import { validatePublicationBundle } from '@wild-force/knowledge/validate';
import {
  executeCli,
  loadCombinedCandidateBundle,
  parseExactArgs,
  requireStringFlag,
  resolveInsideRoot,
  resolveRepositoryRoot,
  writeJsonOutput,
} from './knowledge-cli-lib.mjs';

const usage = 'Usage: knowledge:publish -- --version YYYY-MM-DD.N';

await executeCli(async (argv) => {
  const parsed = parseExactArgs(argv, { '--version': 'value' }, usage);
  const version = requireStringFlag(parsed, '--version', usage);
  const repositoryRoot = resolveRepositoryRoot();
  const bundle = await loadCombinedCandidateBundle(repositoryRoot);
  const validation = validatePublicationBundle(bundle);
  if (validation.errors.length > 0) {
    writeJsonOutput({ status: 'rejected', ...validation });
    process.exitCode = 1;
    return;
  }

  const { publishedRoot: unresolvedPublishedRoot } =
    resolveKnowledgePaths(repositoryRoot);
  const publishedRoot = await resolveInsideRoot(
    repositoryRoot,
    unresolvedPublishedRoot,
    usage,
  );
  const snapshot = await publishSnapshot({
    bundle,
    publishedRoot,
    version,
    createdAt: new Date().toISOString(),
  });
  writeJsonOutput({
    status: 'published',
    version: snapshot.manifest.version,
    snapshotFingerprint: snapshot.manifest.snapshotFingerprint,
    summary: snapshot.manifest.validationSummary,
  });
});
