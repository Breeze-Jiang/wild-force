import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPostgresPool } from '@wild-force/db/pg-driver';
import {
  LocalMigrationUsageError,
  runLocalMigration,
  toSafeLocalMigrationFailure,
  toSafeLocalMigrationResult,
} from './local-migration-lib.mjs';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argument = process.argv.slice(2);
const mode = argument.length === 1 && argument[0] === '--preflight'
  ? 'preflight'
  : argument.length === 1 && argument[0] === '--apply'
    ? 'apply'
    : undefined;

if (!mode) {
  process.stdout.write('{"status":"failed","code":"LOCAL_MIGRATION_USAGE"}\n');
  process.exitCode = 2;
} else {
  try {
    const result = await runLocalMigration({
      env: process.env,
      mode,
      repositoryRoot,
      createPool: createPostgresPool,
    });
    process.stdout.write(`${JSON.stringify(toSafeLocalMigrationResult(result))}\n`);
  } catch (error) {
    process.stdout.write(`${JSON.stringify(toSafeLocalMigrationFailure(error))}\n`);
    process.exitCode = error instanceof LocalMigrationUsageError ? 2 : 1;
  }
}
