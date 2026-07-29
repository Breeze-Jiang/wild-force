import { createAuthDemo } from '../shared/auth-demo.js';

const gate = document.querySelector('#access-gate');
const referenceStage = document.querySelector('#reference-stage');
const returnButton = document.querySelector('#return-to-gate');
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

referenceStage.addEventListener('load', () => {
  document.body.dataset.referenceReady = 'true';
});

const controller = createAuthDemo(gate, {
  onPulse(kind) {
    gate.dataset.pulse = kind;
    window.setTimeout(() => {
      if (gate.dataset.pulse === kind) delete gate.dataset.pulse;
    }, reduceMotion.matches ? 0 : 620);
  },
  onEnter(payload) {
    if (payload.mode === 'reset') {
      gate.dataset.state = 'reset-complete';
      window.setTimeout(() => {
        gate.dataset.state = 'locked';
      }, 1200);
      return;
    }

    gate.dataset.entryMode = payload.mode;
    gate.dataset.state = 'leaving';
    const delay = reduceMotion.matches ? 0 : 1180;
    window.setTimeout(() => {
      gate.hidden = true;
      gate.dataset.state = 'unlocked';
      referenceStage.tabIndex = 0;
      referenceStage.removeAttribute('aria-hidden');
      referenceStage.style.pointerEvents = 'auto';
      returnButton.hidden = false;
      returnButton.focus({ preventScroll: true });
    }, delay);
  },
});

returnButton.addEventListener('click', () => {
  window.location.reload();
});

window.addEventListener('pagehide', () => controller.destroy(), { once: true });
