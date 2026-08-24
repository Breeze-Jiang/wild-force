import { access, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const envPath = path.join(repositoryRoot, 'apps', 'web', '.env.local');

function envMap(text) {
  return new Map(text.split(/\r?\n/).flatMap((line) => {
    const match = line.match(/^([^#=]+)=(.*)$/);
    return match ? [[match[1].trim(), match[2]]] : [];
  }));
}

try {
  await access(envPath);
  const env = envMap(await readFile(envPath, 'utf8'));
  const required = ['DATABASE_URL', 'DATABASE_MIGRATION_URL', 'DATABASE_SSL_MODE', 'AUTH_SECRET', 'AUTH_BASE_URL', 'CHAT_AUTH_QUOTA_ENABLED'];
  const missing = required.filter((key) => !env.get(key)?.trim());
  if (missing.length > 0) throw new Error('missing local environment');
  if (env.get('DATABASE_SSL_MODE') !== 'disable' || env.get('CHAT_AUTH_QUOTA_ENABLED') !== 'true') throw new Error('local safety configuration invalid');
  for (const key of ['DATABASE_URL', 'DATABASE_MIGRATION_URL']) {
    const url = new URL(env.get(key));
    if (!['localhost', '127.0.0.1'].includes(url.hostname) || url.pathname !== '/wild_force') throw new Error('database must be local wild_force');
  }
  const migration = spawnSync(process.execPath, ['--env-file=apps/web/.env.local', 'scripts/local-migrate.mjs', '--preflight'], { cwd: repositoryRoot, encoding: 'utf8', windowsHide: true });
  if (migration.status !== 0) throw new Error('local migration preflight failed');
  const result = JSON.parse(migration.stdout);
  if (result.status !== 'ready' || result.migrationCount !== 9) throw new Error('local migration preflight contract failed');
  process.stdout.write(JSON.stringify({ status: 'passed', database: '127.0.0.1/wild_force', migrationCount: 9, secrets: 'redacted' }) + '\n');
} catch {
  process.stdout.write(JSON.stringify({ status: 'failed', code: 'LOCAL_SETUP_INVALID' }) + '\n');
  process.exitCode = 1;
}
