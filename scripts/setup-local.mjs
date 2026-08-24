import { randomBytes } from 'node:crypto';
import { access, copyFile, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const webRoot = path.join(repositoryRoot, 'apps', 'web');
const envExamplePath = path.join(webRoot, '.env.example');
const envLocalPath = path.join(webRoot, '.env.local');

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: repositoryRoot,
    stdio: 'inherit',
    windowsHide: true,
    ...options,
  });
  if (result.error || result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} failed`);
  }
}

async function ensureLocalEnv() {
  try {
    await access(envLocalPath);
    return 'existing';
  } catch {
    await copyFile(envExamplePath, envLocalPath);
    const current = await readFile(envLocalPath, 'utf8');
    const secret = randomBytes(32).toString('base64url');
    const withSecret = current.replace(/^AUTH_SECRET=.*$/m, `AUTH_SECRET=${secret}`);
    await writeFile(envLocalPath, withSecret, 'utf8');
    return 'created';
  }
}

try {
  const envStatus = await ensureLocalEnv();
  run('docker', ['compose', 'up', '-d']);
  run(process.execPath, ['--env-file=apps/web/.env.local', 'scripts/local-migrate.mjs', '--apply'], {
    env: { ...process.env, WILD_FORCE_LOCAL_MIGRATION_CONFIRM: 'apply' },
  });
  process.stdout.write(JSON.stringify({ status: 'ready', env: envStatus, database: 'local-docker', next: 'corepack pnpm dev:local' }) + '\n');
} catch {
  process.stdout.write(JSON.stringify({ status: 'failed', code: 'LOCAL_SETUP_FAILED' }) + '\n');
  process.exitCode = 1;
}
