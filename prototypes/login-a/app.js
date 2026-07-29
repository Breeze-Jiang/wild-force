import { createAuthDemo } from '../shared/auth-demo.js';

const gate = document.querySelector('#access-gate');
const referenceStage = document.querySelector('#reference-stage');
const returnButton = document.querySelector('#return-to-gate');
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const timers = new Set();

function later(callback, delay) {
  const timer = window.setTimeout(() => {
    timers.delete(timer);
    callback();
  }, delay);
  timers.add(timer);
  return timer;
}

referenceStage.addEventListener('load', () => {
  document.body.dataset.referenceReady = 'true';
});

const controller = createAuthDemo(gate, {
  onPulse(kind) {
    gate.dataset.pulse = kind;
    later(() => {
      if (gate.dataset.pulse === kind) delete gate.dataset.pulse;
    }, reduceMotion.matches ? 0 : 620);
  },
  onEnter(payload) {
    gate.dataset.entryMode = payload.mode;
    gate.dataset.state = 'leaving';
    const delay = reduceMotion.matches ? 0 : 1180;
    later(() => {
      gate.hidden = true;
      gate.dataset.state = 'unlocked';
      referenceStage.tabIndex = 0;
      referenceStage.removeAttribute('aria-hidden');
      referenceStage.style.pointerEvents = 'auto';
      returnButton.hidden = false;
      referenceStage.focus({ preventScroll: true });
    }, delay);
  },
});

returnButton.addEventListener('click', () => {
  window.location.reload();
});

window.addEventListener(
  'pagehide',
  () => {
    timers.forEach((timer) => window.clearTimeout(timer));
    timers.clear();
    controller.destroy();
  },
  { once: true },
);
