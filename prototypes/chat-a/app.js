const allowedStates = new Set([
  'welcome',
  'answer',
  'generating',
  'failure',
  'conflict',
  'safety',
  'model',
]);
const exampleQuestion = '新手一周练几次力量训练合适？';

const shell = document.querySelector('[data-chat-shell]');
const sidebar = document.querySelector('[data-sidebar]');
const workspace = document.querySelector('.workspace');
const views = [...document.querySelectorAll('[data-view]')];
const sidebarToggle = document.querySelector('[data-sidebar-toggle]');
const sidebarOpen = document.querySelector('[data-sidebar-open]');
const mobileSidebarToggle = document.querySelector('[data-mobile-sidebar-toggle]');
const sidebarBackdrop = document.querySelector('[data-sidebar-backdrop]');
const brandHome = document.querySelector('.brand');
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
const stateTargets = [...document.querySelectorAll('[data-state-target]')];
const generationStatus = document.querySelector('[data-generation-status]');
const stopGeneration = document.querySelector('[data-stop-generation]');
const retryGeneration = document.querySelector('[data-retry-generation]');
const prototypeNote = document.querySelector('[data-prototype-note]');
const historyNav = document.querySelector('[data-history]');
const accountToggle = document.querySelector('[data-account-toggle]');
const accountMenu = document.querySelector('[data-account-menu]');
const accountLabel = document.querySelector('[data-account-label]');
const sidebarAccountLabel = document.querySelector('[data-sidebar-account-label]');
const identityModeControls = [...document.querySelectorAll('[data-identity-mode]')];
const logoutDemo = document.querySelector('[data-logout-demo]');
const sessionMenuToggles = [...document.querySelectorAll('[data-session-menu-toggle]')];
const sessionMenus = [...document.querySelectorAll('[data-session-menu]')];
const sessionRenameControls = [...document.querySelectorAll('[data-session-rename]')];
const sessionDeleteControls = [...document.querySelectorAll('[data-session-delete]')];
const sessionDeleteDialog = document.querySelector('[data-session-delete-dialog]');
const deleteCancel = document.querySelector('[data-delete-cancel]');
const deleteConfirm = document.querySelector('[data-delete-confirm]');
const openFeedback = document.querySelector('[data-open-feedback]');
const feedbackDialog = document.querySelector('[data-feedback-dialog]');
const feedbackForm = document.querySelector('[data-feedback-form]');
const feedbackError = document.querySelector('[data-feedback-error]');
const feedbackClose = document.querySelector('[data-dialog-close="feedback"]');
const mobileSidebarMedia = window.matchMedia('(max-width: 760px)');

let pendingDeleteEntry = null;

function normalizeState(hash = location.hash) {
  const state = hash.replace(/^#/, '');
  return allowedStates.has(state) ? state : 'welcome';
}

function readIdentityMode(search = location.search) {
  const mode = new URLSearchParams(search).get('identity');
  return mode === 'account' ? 'account' : 'guest';
}

function navigateToLoginGate() {
  const url = new URL('../login-a/', location.href);
  url.hash = 'login';
  window.location.assign(url);
}

function announce(message) {
  liveRegion.textContent = '';
  window.requestAnimationFrame(() => {
    liveRegion.textContent = message;
  });
}

function openDialog(dialog, opener) {
  if (!dialog) return;
  dialog.returnFocusTo = opener;
  dialog.showModal();
  window.requestAnimationFrame(() => {
    dialog.querySelector('[tabindex="-1"]')?.focus({ preventScroll: true });
  });
}

function closeMenus(except = null, { restoreFocus = false } = {}) {
  let focusTarget = null;

  for (const menu of sessionMenus) {
    if (menu === except) continue;
    const wasOpen = !menu.hidden;
    menu.hidden = true;
    const toggle = menu.closest('[data-session-entry]')?.querySelector('[data-session-menu-toggle]');
    toggle?.setAttribute('aria-expanded', 'false');
    if (restoreFocus && wasOpen) focusTarget ??= toggle;
  }

  if (accountMenu && accountMenu !== except) {
    const wasOpen = !accountMenu.hidden;
    accountMenu.hidden = true;
    accountToggle?.setAttribute('aria-expanded', 'false');
    if (restoreFocus && wasOpen) focusTarget ??= accountToggle;
  }

  focusTarget?.focus();
}

function moveMenuFocus(menu, key) {
  const items = [...menu.querySelectorAll('[role="menuitem"]:not(:disabled)')];
  if (items.length === 0) return;
  const currentIndex = items.indexOf(document.activeElement);
  let nextIndex = currentIndex;

  if (key === 'Home') nextIndex = 0;
  if (key === 'End') nextIndex = items.length - 1;
  if (key === 'ArrowDown') nextIndex = currentIndex < 0 ? 0 : (currentIndex + 1) % items.length;
  if (key === 'ArrowUp') nextIndex = currentIndex < 0 ? items.length - 1 : (currentIndex - 1 + items.length) % items.length;

  items[nextIndex]?.focus();
}

function updateMobileSidebar(open, { announceChange = true, restoreFocus = true } = {}) {
  const wasOpen = shell.dataset.mobileSidebarOpen === 'true';
  const shouldOpen = Boolean(open && mobileSidebarMedia.matches);
  shell.dataset.mobileSidebarOpen = String(shouldOpen);
  mobileSidebarToggle.setAttribute('aria-expanded', String(shouldOpen));
  sidebarBackdrop.hidden = !shouldOpen;

  if (mobileSidebarMedia.matches) {
    sidebar.inert = !shouldOpen;
    workspace.inert = shouldOpen;
    if (shouldOpen) sidebar.removeAttribute('aria-hidden');
    else sidebar.setAttribute('aria-hidden', 'true');
  } else {
    sidebar.inert = false;
    workspace.inert = false;
    sidebar.removeAttribute('aria-hidden');
  }

  if (shouldOpen) {
    closeMenus();
    sidebarToggle.setAttribute('aria-label', '关闭会话栏');
    sidebarToggle.textContent = '←';
    window.requestAnimationFrame(() => sidebarToggle.focus({ preventScroll: true }));
  } else {
    updateSidebar(shell.dataset.sidebarState, { announceChange: false });
    if (wasOpen && restoreFocus && mobileSidebarMedia.matches) {
      mobileSidebarToggle.focus({ preventScroll: true });
    }
  }

  if (announceChange && wasOpen !== shouldOpen) {
    announce(shouldOpen ? '会话栏已打开' : '会话栏已关闭');
  }
}

function trapMobileSidebarFocus(event) {
  if (!mobileSidebarMedia.matches || shell.dataset.mobileSidebarOpen !== 'true') return;
  if (event.key !== 'Tab') return;

  const focusable = [...sidebar.querySelectorAll('a[href], button:not(:disabled)')].filter(
    (element) => !element.hidden && element.getClientRects().length > 0,
  );
  if (focusable.length === 0) return;

  const first = focusable[0];
  const last = focusable.at(-1);
  if (!sidebar.contains(document.activeElement)) {
    event.preventDefault();
    first.focus();
  } else if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

function closeMobileSidebarAfterNavigation() {
  if (mobileSidebarMedia.matches && shell.dataset.mobileSidebarOpen === 'true') {
    updateMobileSidebar(false, { restoreFocus: false });
  }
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
  for (const target of stateTargets) {
    target.toggleAttribute('aria-current', target.dataset.stateTarget === nextState);
  }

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

function setGenerationStatus(status) {
  if (!generationStatus || !stopGeneration) return;
  const stopped = status === 'stopped';
  generationStatus.textContent = stopped
    ? '生成已停止。已显示的内容会保留，你可以继续提问或重新生成。'
    : '蛋白粉不是训练后的必需品。阿野正在核对在什么情况下它只是更方便的蛋白质来源。';
  stopGeneration.disabled = stopped;
  stopGeneration.textContent = stopped ? '已停止' : '停止生成';
  announce(stopped ? '回答生成已停止' : '回答正在生成');
}

function updateIdentityMode(mode) {
  const guest = mode === 'guest';
  shell.dataset.identityMode = guest ? 'guest' : 'account';
  historyNav.hidden = guest;
  accountLabel.textContent = guest ? '游客模式' : '已登录演示';
  sidebarAccountLabel.textContent = guest ? '临时对话' : '已登录演示';
  prototypeNote.textContent = guest
    ? '游客对话不会保存 · 不连接真实账号、知识库或云端历史'
    : '本地界面原型 · 不连接真实账号、知识库或云端历史';
  closeMenus(null, { restoreFocus: true });
  announce(guest ? '已切换为游客演示，会话不会保存' : '已切换为登录演示');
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

for (const target of stateTargets) {
  target.addEventListener('click', () => {
    closeMobileSidebarAfterNavigation();
    setView(target.dataset.stateTarget, { focus: true });
  });
}

stopGeneration?.addEventListener('click', () => {
  setGenerationStatus('stopped');
});

retryGeneration?.addEventListener('click', () => {
  setGenerationStatus('running');
  setView('generating', { focus: true });
});

accountToggle?.addEventListener('click', () => {
  const opening = accountMenu.hidden;
  closeMenus(opening ? accountMenu : null);
  accountMenu.hidden = !opening;
  accountToggle.setAttribute('aria-expanded', String(opening));
  if (opening) accountMenu.querySelector('button')?.focus();
});

for (const control of identityModeControls) {
  control.addEventListener('click', () => {
    const mode = control.dataset.identityMode;
    if (mode === 'account' && shell.dataset.identityMode === 'guest') {
      navigateToLoginGate();
      return;
    }
    updateIdentityMode(mode);
  });
}

logoutDemo?.addEventListener('click', () => {
  setView('welcome');
  updateIdentityMode('guest');
  navigateToLoginGate();
});

for (const toggle of sessionMenuToggles) {
  toggle.addEventListener('click', () => {
    const entry = toggle.closest('[data-session-entry]');
    const menu = entry.querySelector('[data-session-menu]');
    const opening = menu.hidden;
    closeMenus(opening ? menu : null);
    menu.hidden = !opening;
    toggle.setAttribute('aria-expanded', String(opening));
    if (opening) menu.querySelector('button')?.focus();
  });
}

for (const control of sessionRenameControls) {
  control.addEventListener('click', () => {
    const entry = control.closest('[data-session-entry]');
    const title = entry.querySelector('[data-session-title]');
    const more = entry.querySelector('[data-session-menu-toggle]');
    title.textContent = '新手力量训练安排';
    more.setAttribute('aria-label', '新手力量训练安排的更多操作');
    closeMenus();
    more.focus();
    announce('会话已重命名（本地演示）');
  });
}

for (const control of sessionDeleteControls) {
  control.addEventListener('click', () => {
    pendingDeleteEntry = control.closest('[data-session-entry]');
    closeMenus();
    openDialog(sessionDeleteDialog, pendingDeleteEntry.querySelector('[data-session-menu-toggle]'));
  });
}

deleteCancel?.addEventListener('click', () => sessionDeleteDialog.close());

deleteConfirm?.addEventListener('click', () => {
  if (!pendingDeleteEntry) return;
  const deletedCurrentAnswer = normalizeState() === pendingDeleteEntry.dataset.sessionState;
  pendingDeleteEntry.hidden = true;
  sessionDeleteDialog.returnFocusTo = newChat;
  sessionDeleteDialog.close();
  pendingDeleteEntry = null;
  if (deletedCurrentAnswer) setView('welcome', { focus: true });
  announce('会话已从演示历史中删除');
});

openFeedback?.addEventListener('click', () => {
  feedbackError.textContent = '';
  openDialog(feedbackDialog, openFeedback);
});

feedbackClose?.addEventListener('click', () => feedbackDialog.close());

feedbackForm?.addEventListener('submit', (event) => {
  event.preventDefault();
  const selectedReasons = feedbackForm.querySelectorAll('input[name="feedback-reason"]:checked');
  if (selectedReasons.length === 0) {
    feedbackError.textContent = '请至少选择一个需要改进的原因。';
    feedbackForm.querySelector('input[name="feedback-reason"]')?.focus();
    return;
  }
  feedbackForm.reset();
  feedbackError.textContent = '';
  feedbackDialog.close();
  announce('反馈已提交（本地演示）');
});

for (const dialog of [feedbackDialog, sessionDeleteDialog]) {
  dialog?.addEventListener('close', () => dialog.returnFocusTo?.focus());
}

document.addEventListener('keydown', (event) => {
  if (feedbackDialog?.open || sessionDeleteDialog?.open) return;
  if (event.key === 'Escape' && shell.dataset.mobileSidebarOpen === 'true') {
    closeMenus();
    updateMobileSidebar(false);
    return;
  }
  if (event.key === 'Escape') {
    closeMenus(null, { restoreFocus: true });
  }
  trapMobileSidebarFocus(event);
});

for (const menu of [...sessionMenus, accountMenu].filter(Boolean)) {
  menu.addEventListener('keydown', (event) => {
    if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      event.preventDefault();
      moveMenuFocus(menu, event.key);
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeMenus(null, { restoreFocus: true });
    }
  });
}

sidebarToggle?.addEventListener('click', () => {
  if (mobileSidebarMedia.matches) {
    updateMobileSidebar(false);
    return;
  }
  const sidebarState = shell.dataset.sidebarState;
  updateSidebar(sidebarState === 'expanded' ? 'collapsed' : 'expanded');
});

sidebarOpen?.addEventListener('click', () => {
  updateSidebar('expanded');
  sidebarToggle.focus();
});

mobileSidebarToggle?.addEventListener('click', () => updateMobileSidebar(true));
sidebarBackdrop?.addEventListener('click', () => updateMobileSidebar(false));

brandHome?.addEventListener('click', (event) => {
  if (!mobileSidebarMedia.matches) return;
  event.preventDefault();
  closeMobileSidebarAfterNavigation();
  setView('welcome', { focus: true });
});

newChat?.addEventListener('click', () => {
  input.value = '';
  inputError.textContent = '';
  resizeInput();
  closeMobileSidebarAfterNavigation();
  setView('welcome', { focus: true });
});

historyAnswer?.addEventListener('click', () => {
  closeMobileSidebarAfterNavigation();
  openAnswer();
});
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

mobileSidebarMedia.addEventListener('change', () => {
  updateMobileSidebar(false, { announceChange: false, restoreFocus: false });
});

updateIdentityMode(readIdentityMode());

updateMobileSidebar(false, { announceChange: false, restoreFocus: false });

setView(normalizeState(), { updateHash: false });
