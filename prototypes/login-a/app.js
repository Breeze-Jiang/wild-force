import { createAuthDemo } from '../shared/auth-demo.js';
import { createWolfStage } from '../login-b/wolf-stage.js';

const gate = document.querySelector('#access-gate');
const referenceStage = document.querySelector('#reference-stage');
const returnButton = document.querySelector('#return-to-gate');
const identityInput = gate.querySelector('[data-role="identity"]');
const wolfCanvas = gate.querySelector('.wolf-canvas');
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const staticMode = new URLSearchParams(window.location.search).has('static');
const timers = new Set();

const wolfStage = createWolfStage(wolfCanvas, {
  imageUrl: '../login-b/assets/wolf-desktop.png',
  depthUrl: '../login-b/assets/wolf-depth-desktop.png',
  forceStatic: staticMode,
});

const referenceEntrySelector = '#header-talk, #s1-cta > a';
const referenceLoaderBrandSelector = '.font-display.text-3xl.font-bold.tracking-tight';
const referenceLoaderStyleSelector = 'style[data-wild-force-loader-style]';
let referenceDocument = null;
let brandObserver = null;
let authCompleted = false;

function later(callback, delay) {
  const timer = window.setTimeout(() => {
    timers.delete(timer);
    callback();
  }, delay);
  timers.add(timer);
  return timer;
}

function setLoginHash(enabled) {
  const url = new URL(window.location.href);
  url.hash = enabled ? 'login' : '';
  window.history.replaceState(null, '', url);
}

function showReference({ focus = false, replay = false } = {}) {
  gate.hidden = true;
  gate.inert = true;
  gate.setAttribute('aria-hidden', 'true');
  gate.dataset.state = 'closed';
  delete gate.dataset.pulse;

  referenceStage.tabIndex = 0;
  referenceStage.inert = false;
  referenceStage.removeAttribute('aria-hidden');
  referenceStage.style.pointerEvents = 'auto';
  document.body.dataset.view = 'reference';

  returnButton.hidden = !replay;
  returnButton.dataset.destination = replay ? 'login' : '';
  if (replay) returnButton.textContent = '重新查看登录页 A';
  if (focus) referenceStage.focus({ preventScroll: true });
}

function showLoginGate({ focus = true } = {}) {
  gate.hidden = false;
  gate.inert = false;
  gate.removeAttribute('aria-hidden');
  gate.dataset.state = reduceMotion.matches ? 'locked' : 'entering';

  referenceStage.tabIndex = -1;
  referenceStage.inert = true;
  referenceStage.setAttribute('aria-hidden', 'true');
  referenceStage.style.pointerEvents = 'none';
  document.body.dataset.view = 'login';

  returnButton.hidden = false;
  returnButton.dataset.destination = 'reference';
  returnButton.textContent = '返回落地页 A';
  wolfStage.pulse('entrance');
  later(() => {
    if (gate.dataset.state === 'entering') gate.dataset.state = 'locked';
  }, reduceMotion.matches ? 0 : 1400);
  if (focus) window.requestAnimationFrame(() => identityInput.focus({ preventScroll: true }));
}

function reloadIntoLogin() {
  setLoginHash(true);
  window.location.reload();
}

function openLoginGate() {
  if (authCompleted) {
    reloadIntoLogin();
    return;
  }
  setLoginHash(true);
  showLoginGate();
}

function installReferenceLoaderStyles(doc) {
  if (doc.querySelector(referenceLoaderStyleSelector)) return true;
  if (!doc.head) return false;

  const style = doc.createElement('style');
  style.setAttribute('data-wild-force-loader-style', '');
  style.textContent = `
    [data-wild-force-loader-root] {
      background: #d7d6d1 !important;
      color: #121210 !important;
    }
    [data-wild-force-loader-root] .pl-overlay > div,
    [data-wild-force-loader-frame] > div:first-child {
      background: #d7d6d1 !important;
    }
    [data-wild-force-loader-frame] {
      isolation: isolate;
    }
    [data-wild-force-loader-frame] > div:first-child { z-index: 0; }
    [data-wild-force-loader-frame] > svg { z-index: 1; }
    [data-wild-force-loader-frame] > span,
    [data-wild-force-loader-frame] > div:last-child { z-index: 3; }
    [data-wild-force-loader-frame] svg rect {
      stroke: #75604d !important;
      stroke-opacity: 0.62;
    }
    [data-wild-force-loader-frame]::after {
      content: '';
      position: absolute;
      inset: 0;
      z-index: 1;
      pointer-events: none;
      border: 1px solid rgba(117, 96, 77, 0.22);
    }
    [data-wild-force-loader-frame]::before {
      content: '';
      position: absolute;
      inset: 0;
      z-index: 2;
      padding: 2px;
      pointer-events: none;
      background: conic-gradient(
        from var(--wf-loader-angle),
        transparent 0 78%,
        rgba(117, 96, 77, 0.7) 87%,
        #d9542b 94%,
        transparent 100%
      );
      -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
      -webkit-mask-composite: xor;
      mask-composite: exclude;
      animation: wf-loader-trace 1.35s cubic-bezier(0.22, 1, 0.36, 1) 0.32s both;
    }
    [data-wild-force-loader-brand] {
      display: inline-block;
      color: #121210;
      font-family: 'Arial Narrow', 'Roboto Condensed', 'Helvetica Neue', sans-serif !important;
      font-size: 1.65rem !important;
      font-weight: 800 !important;
      line-height: 0.92;
      letter-spacing: 0.08em !important;
      white-space: nowrap;
      transform-origin: center;
      animation: wf-loader-gather 1.72s cubic-bezier(0.22, 1, 0.36, 1) 0.08s both;
    }
    [data-wild-force-loader-tagline] {
      color: #4f4e49;
      letter-spacing: 0.24em !important;
    }
    [data-wild-force-loader-point] {
      color: #121210;
      transform-origin: center;
      animation: wf-loader-calibrate 0.48s cubic-bezier(0.22, 1, 0.36, 1)
        calc(0.14s + var(--wf-point-index) * 0.08s) both;
    }
    [data-wild-force-loader-counter] {
      color: #121210;
      font-variant-numeric: tabular-nums;
      letter-spacing: 0.08em;
    }
    @property --wf-loader-angle {
      syntax: '<angle>';
      inherits: false;
      initial-value: -105deg;
    }
    @keyframes wf-loader-trace {
      0% { opacity: 0; --wf-loader-angle: -105deg; }
      22% { opacity: 0.32; }
      82% { opacity: 0.58; }
      100% { opacity: 0; --wf-loader-angle: 250deg; }
    }
    @keyframes wf-loader-gather {
      0% { opacity: 0.22; letter-spacing: -0.04em; transform: scaleX(0.68); }
      28% { opacity: 1; }
      82% { text-shadow: 0 0 0 rgba(217, 84, 43, 0); transform: scaleX(0.84); }
      91% { text-shadow: 0 0 18px rgba(217, 84, 43, 0.24); transform: scaleX(0.88); }
      100% { text-shadow: 0 0 0 rgba(217, 84, 43, 0); transform: scaleX(0.84); }
    }
    @keyframes wf-loader-calibrate {
      0% { opacity: 0.18; transform: scale(0.55) rotate(-45deg); }
      72% { opacity: 1; transform: scale(1.12) rotate(0deg); }
      100% { opacity: 1; transform: scale(1) rotate(0deg); }
    }
    @media (prefers-reduced-motion: reduce) {
      [data-wild-force-loader-frame]::before { display: none; }
      [data-wild-force-loader-brand],
      [data-wild-force-loader-point] { animation: none !important; }
      [data-wild-force-loader-brand] { opacity: 1; transform: scaleX(0.84); }
      [data-wild-force-loader-point] { opacity: 1; transform: none; }
    }
  `;
  doc.head.append(style);
  return true;
}

function applyReferenceLoaderBrand(doc) {
  if (doc.documentElement?.dataset.wildForceLoaderReady === 'true') return true;
  if (doc.documentElement?.dataset.trionnReady === 'true') return true;

  const brand = [...doc.querySelectorAll(referenceLoaderBrandSelector)].find(
    (node) => node.textContent?.trim().toLowerCase() === 'feylin',
  );
  if (!brand) return false;

  const frame = brand.parentElement?.parentElement;
  const root = frame?.closest('.fixed.inset-0.overflow-hidden');
  const tagline = frame?.nextElementSibling;
  const taglineParts = tagline ? [...tagline.children] : [];
  const strips = root ? [...root.querySelectorAll('.pl-slot-strip')] : [];
  const counter = strips.length === 3 ? strips[0].parentElement?.parentElement : null;
  const points = frame
    ? [...frame.querySelectorAll('span')].filter((node) => node.textContent?.trim() === '+')
    : [];

  if (!root || !frame || taglineParts.length !== 3 || !counter || points.length !== 4) return false;
  if (!installReferenceLoaderStyles(doc)) return false;

  root.setAttribute('data-wild-force-loader-root', '');
  frame.setAttribute('data-wild-force-loader-frame', '');
  brand.setAttribute('data-wild-force-loader-brand', '');
  brand.textContent = 'WILD FORCE';
  tagline.setAttribute('data-wild-force-loader-tagline', '');
  taglineParts[0].textContent = 'AWAKEN';
  taglineParts[1].textContent = '·';
  taglineParts[2].textContent = 'THE FORCE';
  counter.setAttribute('data-wild-force-loader-counter', '');
  points.forEach((point, index) => {
    point.setAttribute('data-wild-force-loader-point', '');
    point.style.setProperty('--wf-point-index', String(index));
  });
  doc.documentElement.dataset.wildForceLoaderReady = 'true';
  return true;
}

function applyReferenceHeaderBrand(doc) {
  const logo = doc.querySelector('#header-logo');
  if (!logo) return false;

  logo.setAttribute('aria-label', 'Wild Force Home');
  const logoText = logo.querySelector('svg text');
  if (!logoText) return false;

  logoText.textContent = 'WILD FORCE';
  logoText.setAttribute('font-size', '15');
  logoText.setAttribute('letter-spacing', '1');
  logoText.setAttribute('textLength', '90');
  logoText.setAttribute('lengthAdjust', 'spacingAndGlyphs');
  return true;
}

function applyReferenceBrand(doc) {
  const loaderReady = applyReferenceLoaderBrand(doc);
  const headerReady = applyReferenceHeaderBrand(doc);
  return loaderReady && headerReady;
}

function waitForReferenceBrand(doc) {
  brandObserver?.disconnect();
  brandObserver = null;

  if (applyReferenceBrand(doc)) {
    document.body.dataset.referenceReady = 'true';
    return;
  }
  if (!doc.documentElement) return;

  brandObserver = new MutationObserver(() => {
    if (!applyReferenceBrand(doc)) return;
    brandObserver?.disconnect();
    brandObserver = null;
    document.body.dataset.referenceReady = 'true';
  });
  brandObserver.observe(doc.documentElement, { childList: true, subtree: true });
}

function handleReferenceClick(event) {
  const target = event.target?.closest ? event.target : event.target?.parentElement;
  const link = target?.closest?.('a');
  if (!link?.matches(referenceEntrySelector)) return;

  event.preventDefault();
  event.stopImmediatePropagation();
  openLoginGate();
}

function wireReferencePage() {
  const nextDocument = referenceStage.contentDocument;
  if (!nextDocument) return;

  referenceDocument?.removeEventListener('click', handleReferenceClick, true);
  referenceDocument = nextDocument;
  waitForReferenceBrand(referenceDocument);
  referenceDocument.addEventListener('click', handleReferenceClick, true);
}

const controller = createAuthDemo(gate, {
  initialAuthKind: 'code',
  entryLabel: '进入阿野',
  onPulse(kind) {
    wolfStage.pulse(kind);
    gate.dataset.pulse = kind;
    later(() => {
      if (gate.dataset.pulse === kind) delete gate.dataset.pulse;
    }, reduceMotion.matches ? 0 : 680);
  },
  onEnter(payload) {
    authCompleted = true;
    gate.dataset.entryMode = payload.mode;
    gate.dataset.state = 'leaving';
    wolfStage.pulse('success');
    const delay = reduceMotion.matches ? 0 : 1180;
    later(() => {
      setLoginHash(false);
      showReference({ focus: true, replay: true });
    }, delay);
  },
});

function handleGateFocus(event) {
  if (!event.target.matches('[data-role="identity"], [data-role="secret"]')) return;
  wolfStage.pulse('focus');
}

gate.addEventListener('focusin', handleGateFocus);

referenceStage.addEventListener('load', () => {
  wireReferencePage();
  if (window.location.hash === '#login') showLoginGate();
});
if (referenceStage.contentDocument) wireReferencePage();

returnButton.addEventListener('click', () => {
  if (returnButton.dataset.destination === 'login') {
    reloadIntoLogin();
    return;
  }
  setLoginHash(false);
  showReference({ focus: true });
});

if (window.location.hash === '#login') showLoginGate();
else showReference();

window.addEventListener(
  'pagehide',
  () => {
    timers.forEach((timer) => window.clearTimeout(timer));
    timers.clear();
    brandObserver?.disconnect();
    referenceDocument?.removeEventListener('click', handleReferenceClick, true);
    gate.removeEventListener('focusin', handleGateFocus);
    wolfStage.destroy();
    controller.destroy();
  },
  { once: true },
);
