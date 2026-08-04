import { execFile } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';

const runFile = promisify(execFile);
const targetUrl = process.argv[2] ?? 'http://127.0.0.1:8770/prototypes/login-a/';
const outputPath =
  process.argv[3] ?? 'C:/Users/38335/AppData/Local/Temp/wild-force-portal-trace.json';
const session = `wild-force-portal-${process.pid}`;
const baselineOriginalRafMs = 1801;
const requiredRafReduction = 0.85;
const maximumGpuTasks = 1000;
const agentBrowserExecutable = process.platform === 'win32' ? process.execPath : 'agent-browser';
const agentBrowserPrefix =
  process.platform === 'win32'
    ? [path.join(process.env.APPDATA, 'npm', 'node_modules', 'agent-browser', 'bin', 'agent-browser.js')]
    : [];

async function browser(...args) {
  return runFile(agentBrowserExecutable, [...agentBrowserPrefix, '--session', session, ...args], {
    windowsHide: true,
    maxBuffer: 10 * 1024 * 1024,
    timeout: 30_000,
  });
}

function connectCdp(url) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url);
    socket.addEventListener('open', () => resolve(socket), { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
}

function createCdpClient(socket) {
  let nextId = 1;
  const pending = new Map();
  const listeners = new Map();

  socket.addEventListener('message', (event) => {
    const message = JSON.parse(String(event.data));
    if (message.id) {
      const request = pending.get(message.id);
      if (!request) return;
      pending.delete(message.id);
      if (message.error) request.reject(new Error(message.error.message));
      else request.resolve(message.result ?? {});
      return;
    }
    const handlers = listeners.get(message.method) ?? [];
    handlers.forEach((handler) => handler(message.params ?? {}));
  });

  function send(method, params = {}, sessionId) {
    const id = nextId;
    nextId += 1;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
  }

  function on(method, handler) {
    const handlers = listeners.get(method) ?? [];
    handlers.push(handler);
    listeners.set(method, handlers);
  }

  return { send, on };
}

function wait(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function summarizeTrace(traceEvents, originalFrame) {
  const ctaMark = traceEvents.find((event) => event.name === 'wild-force-trace-cta');
  const click = traceEvents.find(
    (event) =>
      event.name === 'EventDispatch' &&
      event.args?.data?.type === 'click' &&
      (!ctaMark || event.ts >= ctaMark.ts),
  );
  if (!originalFrame || !click) throw new Error('Trace does not contain the reference frame or CTA click.');

  const measurementEnd = click.ts + 1_700_000;
  const inWindow = (event) => event.ts >= click.ts && event.ts <= measurementEnd;
  const originalRaf = traceEvents.filter(
    (event) =>
      event.name === 'FireAnimationFrame' &&
      event.args?.data?.frame === originalFrame &&
      inWindow(event),
  );
  const gpuTasks = traceEvents.filter((event) => event.name === 'GPUTask' && inWindow(event));
  const originalRafMs = originalRaf.reduce((total, event) => total + (event.dur ?? 0), 0) / 1000;
  const reduction = 1 - originalRafMs / baselineOriginalRafMs;

  return {
    measurementWindowMs: 1700,
    baselineOriginalRafMs,
    originalRaf: {
      count: originalRaf.length,
      totalMs: Number(originalRafMs.toFixed(3)),
      maxMs: Number((Math.max(0, ...originalRaf.map((event) => event.dur ?? 0)) / 1000).toFixed(3)),
      reductionPercent: Number((reduction * 100).toFixed(2)),
      passed: reduction >= requiredRafReduction,
    },
    gpuTasks: {
      count: gpuTasks.length,
      totalMs: Number(
        (gpuTasks.reduce((total, event) => total + (event.dur ?? 0), 0) / 1000).toFixed(3),
      ),
      maxMs: Number((Math.max(0, ...gpuTasks.map((event) => event.dur ?? 0)) / 1000).toFixed(3)),
      passed: gpuTasks.length <= maximumGpuTasks,
    },
  };
}

let socket;
try {
  console.error('Opening the performance probe page…');
  await browser('open', targetUrl);
  await browser('set', 'viewport', '1440', '1000');
  await browser('wait', '3500');
  console.error('Connecting to Chromium tracing…');
  const { stdout } = await browser('get', 'cdp-url');
  const cdpUrl = stdout.match(/ws:\/\/\S+/)?.[0];
  if (!cdpUrl) throw new Error('agent-browser did not expose a CDP endpoint.');

  socket = await connectCdp(cdpUrl);
  const cdp = createCdpClient(socket);
  const { targetInfos } = await cdp.send('Target.getTargets');
  const pageTarget = targetInfos.find((target) => target.type === 'page' && target.url === targetUrl);
  if (!pageTarget) throw new Error(`No page target found for ${targetUrl}`);
  const { sessionId } = await cdp.send('Target.attachToTarget', {
    targetId: pageTarget.targetId,
    flatten: true,
  });
  const { frameTree } = await cdp.send('Page.getFrameTree', {}, sessionId);
  const referenceUrl = `${targetUrl.replace(/\/$/, '')}/original.html`;
  const frames = [frameTree];
  let originalFrame;
  while (frames.length) {
    const current = frames.shift();
    if (current.frame.url === referenceUrl) {
      originalFrame = current.frame.id;
      break;
    }
    frames.push(...(current.childFrames ?? []));
  }
  if (!originalFrame) throw new Error(`No reference frame found for ${referenceUrl}`);

  const traceEvents = [];
  let finishTrace;
  const traceComplete = new Promise((resolve) => {
    finishTrace = resolve;
  });
  cdp.on('Tracing.dataCollected', ({ value = [] }) => traceEvents.push(...value));
  cdp.on('Tracing.tracingComplete', () => finishTrace());

  await cdp.send('Tracing.start', {
    categories: [
      'devtools.timeline',
      'disabled-by-default-devtools.timeline',
      'disabled-by-default-devtools.timeline.frame',
      'blink.user_timing',
      'gpu',
    ].join(','),
    options: 'sampling-frequency=10000',
    transferMode: 'ReportEvents',
  });
  console.error('Recording the CTA handoff…');
  await wait(500);
  await cdp.send(
    'Runtime.evaluate',
    {
      expression:
        "performance.mark('wild-force-trace-cta'); document.querySelector('#reference-stage').contentDocument.querySelector('#s1-cta > a').click()",
      userGesture: true,
      awaitPromise: true,
    },
    sessionId,
  );
  await wait(1700);
  await cdp.send('Tracing.end');
  await Promise.race([
    traceComplete,
    wait(30_000).then(() => {
      throw new Error('Chromium did not finish the trace within 30 seconds.');
    }),
  ]);

  console.error('Analyzing the trace…');
  const summary = summarizeTrace(traceEvents, originalFrame);
  await writeFile(outputPath, JSON.stringify({ metadata: { targetUrl, summary }, traceEvents }));
  console.log(JSON.stringify({ outputPath, ...summary }, null, 2));
  if (!summary.originalRaf.passed || !summary.gpuTasks.passed) process.exitCode = 1;
} finally {
  socket?.close();
  await browser('close').catch(() => {});
}
