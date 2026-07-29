import { createAuthDemo } from '../shared/auth-demo.js';
import { createWolfStage } from './wolf-stage.js';

const app = document.querySelector('#wild-app');
const stageElement = document.querySelector('[data-wolf-stage]');
const canvas = stageElement.querySelector('canvas');
const entryState = document.querySelector('[data-role="entry-state"]');
const authShell = document.querySelector('.auth-shell');
const replayButton = document.querySelector('[data-action="replay"]');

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
    if (payload.mode === 'reset') {
      app.dataset.resetComplete = 'true';
      window.setTimeout(() => delete app.dataset.resetComplete, 1400);
      return;
    }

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
      : '正式版本将在这里继续到你的对话与云端历史。';
    authShell.setAttribute('aria-hidden', 'true');
    entryState.setAttribute('aria-hidden', 'false');
    wolfStage.pulse('success');
    window.setTimeout(() => replayButton.focus({ preventScroll: true }), 520);
  },
});

replayButton.addEventListener('click', () => window.location.reload());
window.addEventListener(
  'pagehide',
  () => {
    controller.destroy();
    wolfStage.destroy();
  },
  { once: true },
);
