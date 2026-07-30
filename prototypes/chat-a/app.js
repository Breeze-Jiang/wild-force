const allowedStates = new Set(['welcome', 'answer']);
const exampleQuestion = '新手一周练几次力量训练合适？';

const shell = document.querySelector('[data-chat-shell]');
const views = [...document.querySelectorAll('[data-view]')];
const sidebarToggle = document.querySelector('[data-sidebar-toggle]');
const newChat = document.querySelector('[data-new-chat]');
const historyAnswer = document.querySelector('[data-history-answer]');
const exampleAnswer = document.querySelector('[data-example-answer]');
const composePrompts = [...document.querySelectorAll('[data-compose-prompt]')];
const form = document.querySelector('[data-chat-form]');
const input = document.querySelector('[data-chat-input]');
const inputError = document.querySelector('[data-input-error]');
const sourceToggle = document.querySelector('[data-source-toggle]');
const sourceList = document.querySelector('[data-source-list]');
const sourceLabel = document.querySelector('[data-source-label]');
const answerActions = [...document.querySelectorAll('[data-answer-action]')];
const liveRegion = document.querySelector('[data-live-region]');

function normalizeState(hash = location.hash) {
  const state = hash.replace(/^#/, '');
  return allowedStates.has(state) ? state : 'welcome';
}

function announce(message) {
  liveRegion.textContent = '';
  window.requestAnimationFrame(() => {
    liveRegion.textContent = message;
  });
}

function resizeInput() {
  input.style.height = 'auto';
  input.style.height = `${Math.min(input.scrollHeight, 112)}px`;
}

function setView(state, { updateHash = true, focus = false } = {}) {
  const nextState = allowedStates.has(state) ? state : 'welcome';

  for (const view of views) {
    const active = view.dataset.view === nextState;
    view.hidden = !active;
    view.inert = !active;
  }

  document.documentElement.dataset.chatPrototype = nextState;
  historyAnswer?.toggleAttribute('aria-current', nextState === 'answer');

  if (updateHash && location.hash !== `#${nextState}`) {
    location.hash = nextState;
  }

  if (!updateHash && !allowedStates.has(location.hash.slice(1))) {
    history.replaceState(null, '', '#welcome');
  }

  if (focus) {
    const heading = document.querySelector(`[data-view="${nextState}"] h1`);
    heading?.setAttribute('tabindex', '-1');
    heading?.focus({ preventScroll: true });
  }
}

function openAnswer() {
  inputError.textContent = '';
  setView('answer', { focus: true });
}

function updateSidebar(state, { announceChange = true } = {}) {
  const nextState = state === 'collapsed' ? 'collapsed' : 'expanded';
  const expanded = nextState === 'expanded';
  shell.dataset.sidebarState = nextState;
  sidebarToggle.setAttribute('aria-expanded', String(expanded));
  sidebarToggle.setAttribute('aria-label', expanded ? '收起会话栏' : '展开会话栏');
  sidebarToggle.textContent = expanded ? '←' : '→';
  if (announceChange) announce(expanded ? '会话栏已展开' : '会话栏已收起');
}

window.addEventListener('hashchange', () => {
  setView(normalizeState(), { updateHash: false });
});

sidebarToggle?.addEventListener('click', () => {
  const sidebarState = shell.dataset.sidebarState;
  updateSidebar(sidebarState === 'expanded' ? 'collapsed' : 'expanded');
});

newChat?.addEventListener('click', () => {
  input.value = '';
  inputError.textContent = '';
  resizeInput();
  setView('welcome', { focus: true });
});

historyAnswer?.addEventListener('click', openAnswer);
exampleAnswer?.addEventListener('click', openAnswer);

for (const prompt of composePrompts) {
  prompt.addEventListener('click', () => {
    input.value = prompt.dataset.composePrompt;
    inputError.textContent = '当前原型只演示第一条问题的完整回答。';
    resizeInput();
    input.focus();
    announce('问题已填入；当前原型只演示第一条问题的完整回答。');
  });
}

input?.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    form.requestSubmit();
  }
});

input?.addEventListener('input', () => {
  inputError.textContent = '';
  resizeInput();
});

form?.addEventListener('submit', (event) => {
  event.preventDefault();
  const question = input.value.trim();

  if (!question) {
    inputError.textContent = '请输入问题后再发送。';
    input.focus();
    return;
  }

  if (question !== exampleQuestion) {
    inputError.textContent = `当前原型只演示“${exampleQuestion}”的完整回答。`;
    input.focus();
    return;
  }

  openAnswer();
});

sourceToggle?.addEventListener('click', () => {
  const expanded = sourceToggle.getAttribute('aria-expanded') === 'true';
  sourceToggle.setAttribute('aria-expanded', String(!expanded));
  sourceList.hidden = expanded;
  sourceLabel.textContent = expanded ? '展开' : '收起';
  announce(expanded ? '来源已收起' : '来源已展开');
});

for (const action of answerActions) {
  action.addEventListener('click', () => {
    announce(action.dataset.answerAction);
    action.dataset.feedback = 'true';
    window.setTimeout(() => delete action.dataset.feedback, 1200);
  });
}

if (window.matchMedia('(max-width: 760px)').matches) {
  updateSidebar('collapsed', { announceChange: false });
}

setView(normalizeState(), { updateHash: false });
