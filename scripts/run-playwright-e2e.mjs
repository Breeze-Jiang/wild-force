import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const webRoot = path.join(root, 'apps', 'web');
const nextCli = path.join(webRoot, 'node_modules', 'next', 'dist', 'bin', 'next');
const playwrightCli = path.join(root, 'node_modules', '@playwright', 'test', 'cli.js');
const testEnv = {
  ...process.env,
  APP_ENV: 'test',
  APP_VERSION: 'foundation-e2e',
  DATABASE_URL: '',
  DATABASE_MIGRATION_URL: '',
  AUTH_SECRET: '',
  AUTH_BASE_URL: '',
};

let activeChild = null;
let server = null;
let shuttingDown = false;

function spawnNode(entry, args, cwd) {
  const child = spawn(process.execPath, [entry, ...args], {
    cwd,
    env: testEnv,
    stdio: 'inherit',
    windowsHide: true,
  });
  activeChild = child;
  return child;
}

function waitForExit(child) {
  return new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('exit', (code, signal) => {
      if (activeChild === child) activeChild = null;
      resolve({ code, signal });
    });
  });
}

async function stopProcessTree(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  if (process.platform === 'win32') {
    const killer = spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], {
      stdio: 'ignore',
      windowsHide: true,
    });
    await waitForExit(killer).catch(() => undefined);
    return;
  }
  child.kill('SIGTERM');
  await Promise.race([
    waitForExit(child).catch(() => undefined),
    new Promise((resolve) => setTimeout(resolve, 3_000)),
  ]);
  if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
}

async function shutdown(exitCode) {
  if (shuttingDown) return;
  shuttingDown = true;
  await stopProcessTree(activeChild);
  if (server !== activeChild) await stopProcessTree(server);
  process.exit(exitCode);
}

process.once('SIGINT', () => void shutdown(130));
process.once('SIGTERM', () => void shutdown(143));

async function waitForHealth() {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    if (server?.exitCode !== null || server?.signalCode !== null) {
      throw new Error('Playwright web server exited before becoming healthy');
    }
    try {
      const response = await fetch('http://127.0.0.1:3100/api/health');
      if (response.ok) return;
    } catch {
      // The server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error('Timed out waiting for the Playwright web server');
}

try {
  const build = spawnNode(nextCli, ['build'], webRoot);
  const buildResult = await waitForExit(build);
  if (buildResult.code !== 0) await shutdown(buildResult.code ?? 1);

  server = spawnNode(
    nextCli,
    ['start', '--hostname', '127.0.0.1', '--port', '3100'],
    webRoot,
  );
  await waitForHealth();

  const forwardedArgs = process.argv.slice(2).filter((arg, index) => !(index === 0 && arg === '--'));
  const runner = spawnNode(playwrightCli, ['test', ...forwardedArgs], root);
  const testResult = await waitForExit(runner);
  await shutdown(testResult.code ?? 1);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  await shutdown(1);
}
