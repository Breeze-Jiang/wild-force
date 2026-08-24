import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { knowledgeSnapshotSchema } from '@wild-force/contracts/knowledge';
import { parseDatabaseRuntimeConfig } from '@wild-force/db/runtime';
import { createPostgresPool } from '@wild-force/db/pg-driver';
import {
  projectAuthorityCoreClaimSegments,
} from '@wild-force/knowledge/postgres-knowledge-index';
import { projectAuthorityCoreSnapshot } from '@wild-force/knowledge/postgres-store';
import {
  CliOperationalError,
  CliUsageError,
  executeCli,
  resolveInsideRoot,
  resolveRepositoryRoot,
  requireStringFlag,
  parseExactArgs,
  writeJsonOutput,
} from './knowledge-cli-lib.mjs';

const usage = 'Usage: knowledge:index-local --version YYYY-MM-DD.N';
const versionPattern = /^\d{4}-\d{2}-\d{2}\.\d+$/;

function localDatabaseConfig() {
  const connectionString =
    process.env.WILD_FORCE_DATABASE_INTEGRATION_URL ?? process.env.DATABASE_URL;
  const config = parseDatabaseRuntimeConfig({
    DATABASE_URL: connectionString,
    DATABASE_SSL_MODE: 'disable',
    DATABASE_POOL_MAX: '2',
  });
  if (config.status !== 'ready') {
    throw new CliUsageError(
      'Local knowledge indexing requires WILD_FORCE_DATABASE_INTEGRATION_URL or DATABASE_URL.',
    );
  }
  const parsed = new URL(config.connectionString);
  const database = decodeURIComponent(parsed.pathname.slice(1));
  if (
    !['localhost', '127.0.0.1'].includes(parsed.hostname) ||
    database !== 'wild_force_adapter_test'
  ) {
    throw new CliUsageError(
      'Local knowledge indexing only allows localhost/127.0.0.1 and database wild_force_adapter_test.',
    );
  }
  return config;
}

await executeCli(async (argv) => {
  const parsed = parseExactArgs(argv, { '--version': 'value' }, usage);
  const version = requireStringFlag(parsed, '--version', usage);
  if (!versionPattern.test(version)) throw new CliUsageError(usage);

  const repositoryRoot = resolveRepositoryRoot();
  const snapshotPath = await resolveInsideRoot(
    repositoryRoot,
    path.join('content', 'knowledge', 'published', version, 'snapshot.json'),
    'Knowledge snapshot path must remain inside the repository root.',
  );
  let snapshot;
  try {
    snapshot = knowledgeSnapshotSchema.parse(
      JSON.parse(await readFile(snapshotPath, 'utf8')),
    );
  } catch (error) {
    throw new CliOperationalError('Knowledge snapshot is missing or invalid.', {
      cause: error,
    });
  }
  if (snapshot.manifest.version !== version) {
    throw new CliOperationalError('Knowledge snapshot version does not match --version.');
  }

  const pool = createPostgresPool(localDatabaseConfig());
  try {
    const projection = await projectAuthorityCoreSnapshot(pool, snapshot);
    const segments = await projectAuthorityCoreClaimSegments(pool, snapshot);
    writeJsonOutput({
      status: 'indexed',
      mode: 'postgres-local',
      snapshotVersion: projection.snapshotVersion,
      counts: projection.counts,
      segmentCount: segments.segmentCount,
    });
  } catch (error) {
    throw new CliOperationalError('Local knowledge indexing failed.', { cause: error });
  } finally {
    await pool.end();
  }
});
