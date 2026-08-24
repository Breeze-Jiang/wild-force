import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const webRoot = path.join(repositoryRoot, 'apps', 'web');
const requireFromWeb = createRequire(path.join(webRoot, 'package.json'));
const nextBin = requireFromWeb.resolve('next/dist/bin/next');

function resolvePort(value) {
  const port = Number.parseInt(value ?? '3000', 10);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error('WILD_FORCE_MVP_PORT must be an integer between 1 and 65535');
  }
  return port;
}

const port = resolvePort(process.env.WILD_FORCE_MVP_PORT);
const child = spawn(
  process.execPath,
  [nextBin, 'dev', '--hostname', '127.0.0.1', '--port', String(port)],
  {
    cwd: webRoot,
    env: {
      ...process.env,
      APP_ENV: 'demo',
      CHAT_AUTH_QUOTA_ENABLED: 'false',
      KNOWLEDGE_RETRIEVAL_MODE: 'keyword',
      NEXT_DIST_DIR: '.next-mvp',
      NEXT_TELEMETRY_DISABLED: '1',
    },
    stdio: 'inherit',
    windowsHide: false,
  },
);

let stopping = false;
function stop(signal) {
  if (stopping || child.exitCode !== null) return;
  stopping = true;
  child.kill(signal);
}

process.on('SIGINT', () => stop('SIGINT'));
process.on('SIGTERM', () => stop('SIGTERM'));

console.log(`[wild-force] 本地 MVP: http://127.0.0.1:${port}`);
console.log('[wild-force] APP_ENV=demo，仅使用已发布知识快照和离线演示模型，不连接外部服务。');

child.once('exit', (code, signal) => {
  process.exitCode = code ?? (signal ? 1 : 0);
});
