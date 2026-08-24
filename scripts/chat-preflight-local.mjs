import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  LocalChatPreflightError,
  runLocalChatPreflight,
  validateLocalChatPreflightEnv,
} from './chat-preflight-local-lib.mjs';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const webRoot = path.join(repositoryRoot, 'apps', 'web');

function writeJson(value) {
  process.stdout.write(`${JSON.stringify(value)}\n`);
}

async function reservePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (!address || typeof address === 'string') {
        server.close(() => reject(new Error('local port allocation failed')));
        return;
      }
      server.close((error) => error ? reject(error) : resolve(address.port));
    });
  });
}

async function waitForServer(baseUrl, child, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new LocalChatPreflightError('server', 'START_FAILED', 1);
    try {
      const response = await fetch(`${baseUrl}/api/health`, { signal: AbortSignal.timeout(1_000) });
      if (response.ok) return;
    } catch {
      // The development server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new LocalChatPreflightError('server', 'START_TIMEOUT', 1);
}

async function stopServer(child) {
  if (child.exitCode !== null) return;
  child.kill('SIGTERM');
  await Promise.race([
    new Promise((resolve) => child.once('exit', resolve)),
    new Promise((resolve) => setTimeout(resolve, 5_000)),
  ]);
  if (child.exitCode === null) child.kill('SIGKILL');
}

async function main() {
  validateLocalChatPreflightEnv(process.env);
  const port = await reservePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const requireFromWeb = createRequire(path.join(webRoot, 'package.json'));
  const nextBin = requireFromWeb.resolve('next/dist/bin/next');
  const child = spawn(
    process.execPath,
    [nextBin, 'dev', '--hostname', '127.0.0.1', '--port', String(port)],
    {
      cwd: webRoot,
      env: { ...process.env, AUTH_BASE_URL: baseUrl },
      stdio: 'ignore',
      windowsHide: true,
    },
  );
  try {
    await waitForServer(baseUrl, child);
    const summary = await runLocalChatPreflight({
      env: process.env,
      post(request) {
        return fetch(`${baseUrl}/api/chat`, {
          method: request.method,
          headers: request.headers,
          body: request.body,
          duplex: 'half',
          signal: request.signal,
        });
      },
    });
    writeJson(summary);
  } finally {
    await stopServer(child);
  }
}

try {
  await main();
} catch (error) {
  if (error instanceof LocalChatPreflightError) {
    writeJson({ status: 'failed', stage: error.stage, code: error.code });
    process.exitCode = error.exitCode;
  } else {
    writeJson({ status: 'failed', stage: 'internal', code: 'UNEXPECTED_FAILURE' });
    process.exitCode = 1;
  }
}
