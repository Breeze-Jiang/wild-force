import { createAuthDemo } from '../shared/auth-demo.js';
import { createWolfStage } from './wolf-stage.js';

const app = document.querySelector('#wild-app');
const stageElement = document.querySelector('[data-wolf-stage]');
const canvas = stageElement.querySelector('canvas');
const entryState = document.querySelector('[data-role="entry-state"]');
const authShell = document.querySelector('.auth-shell');
const replayButton = document.querySelector('[data-action="replay"]');
const timers = new Set();

function later(callback, delay) {
  const timer = window.setTimeout(() => {
    timers.delete(timer);
    callback();
  }, delay);
  timers.add(timer);
  return timer;
}

const useMobileAsset = window.matchMedia('(max-width: 899px)').matches;
const staticQuery = new URLSearchParams(window.location.search).get('static') === '1';

const wolfStage = createWolfStage(canvas, {
  imageUrl: useMobileAsset ? './assets/wolf-mobile.jpg' : './assets/wolf-desktop.png',
  depthUrl: useMobileAsset
    ? './assets/wolf-depth-mobile.jpg'
    : './assets/wolf-depth-desktop.png',
  forceStatic: staticQuery,
});

const controller = createAuthDemo(app, {
  onPulse(kind) {
    wolfStage.pulse(kind);
  },
  onEnter(payload) {
    const guest = payload.mode === 'guest';
    app.dataset.entry = guest ? 'guest' : 'account';
    entryState.querySelector('[data-role="entry-kicker"]').textContent = guest
      ? '游客模式'
      : '身份已确认';
    entryState.querySelector('[data-role="entry-title"]').textContent = guest
      ? '本机体验'
      : '进入阿野';
    entryState.querySelector('[data-role="entry-copy"]').textContent = guest
      ? '这次不会建立账号或上传记录；刷新页面后可重新选择登录。'
      : '当前仍为本地演示，不会建立账号或上传记录；正式版本将在这里继续到你的对话。';
    authShell.setAttribute('aria-hidden', 'true');
    authShell.inert = true;
    entryState.setAttribute('aria-hidden', 'false');
    entryState.inert = false;
    wolfStage.pulse('success');
    later(() => replayButton.focus({ preventScroll: true }), 520);
  },
});

replayButton.addEventListener('click', () => window.location.reload());
window.addEventListener(
  'pagehide',
  () => {
    timers.forEach((timer) => window.clearTimeout(timer));
    timers.clear();
    controller.destroy();
    wolfStage.destroy();
  },
  { once: true },
);
