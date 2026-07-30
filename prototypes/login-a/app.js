import { createAuthDemo } from '../shared/auth-demo.js';

const gate = document.querySelector('#access-gate');
const referenceStage = document.querySelector('#reference-stage');
const returnButton = document.querySelector('#return-to-gate');
const identityInput = gate.querySelector('[data-role="identity"]');
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const timers = new Set();

const referenceEntrySelector = '#header-talk, #s1-cta > a';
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
  gate.dataset.state = 'locked';

  referenceStage.tabIndex = -1;
  referenceStage.inert = true;
  referenceStage.setAttribute('aria-hidden', 'true');
  referenceStage.style.pointerEvents = 'none';
  document.body.dataset.view = 'login';

  returnButton.hidden = false;
  returnButton.dataset.destination = 'reference';
  returnButton.textContent = '返回落地页 A';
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

function applyReferenceBrand(doc) {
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

function waitForReferenceBrand(doc) {
  brandObserver?.disconnect();
  brandObserver = null;

  if (applyReferenceBrand(doc)) {
    document.body.dataset.referenceReady = 'true';
    return;
  }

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
  onPulse(kind) {
    gate.dataset.pulse = kind;
    later(() => {
      if (gate.dataset.pulse === kind) delete gate.dataset.pulse;
    }, reduceMotion.matches ? 0 : 620);
  },
  onEnter(payload) {
    authCompleted = true;
    gate.dataset.entryMode = payload.mode;
    gate.dataset.state = 'leaving';
    const delay = reduceMotion.matches ? 0 : 1180;
    later(() => {
      setLoginHash(false);
      showReference({ focus: true, replay: true });
    }, delay);
  },
});

referenceStage.addEventListener('load', () => {
  wireReferencePage();
  if (window.location.hash === '#login') showLoginGate();
});
if (referenceStage.contentDocument?.readyState === 'complete') wireReferencePage();

returnButton.addEventListener('click', () => {
  if (returnButton.dataset.destination === 'login') {
    reloadIntoLogin();
    return;
  }
  setLoginHash(false);
  showReference({ focus: true });
});

if (window.location.hash === '#login') showLoginGate({ focus: false });
else showReference();

window.addEventListener(
  'pagehide',
  () => {
    timers.forEach((timer) => window.clearTimeout(timer));
    timers.clear();
    brandObserver?.disconnect();
    referenceDocument?.removeEventListener('click', handleReferenceClick, true);
    controller.destroy();
  },
  { once: true },
);
