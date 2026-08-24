import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyMigrations } from '@wild-force/db/migrator';
import { createPostgresPool } from '@wild-force/db/pg-driver';
import {
  CloudMigrationUsageError,
  runCloudMigration,
  toSafeCloudMigrationFailure,
  toSafeCloudMigrationResult,
} from './cloud-migration-lib.mjs';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argument = process.argv.slice(2);
const mode = argument.length === 1 && argument[0] === '--preflight'
  ? 'preflight'
  : argument.length === 1 && argument[0] === '--apply'
    ? 'apply'
    : undefined;

if (!mode) {
  process.stdout.write('{"status":"failed","code":"CLOUD_MIGRATION_USAGE"}\n');
  process.exitCode = 2;
} else {
  try {
    const result = await runCloudMigration({
      env: process.env,
      mode,
      repositoryRoot,
      createPool: createPostgresPool,
      applyMigrations,
    });
    process.stdout.write(`${JSON.stringify(toSafeCloudMigrationResult(result))}\n`);
  } catch (error) {
    process.stdout.write(`${JSON.stringify(toSafeCloudMigrationFailure(error))}\n`);
    process.exitCode = error instanceof CloudMigrationUsageError ? 2 : 1;
  }
}
