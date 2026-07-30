const DEMO_CODE = '246810';
const WHITELIST = new Set(['demo@wildforce.local', '13800138000']);

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^1\d{10}$/;

export function createAuthDemo(root, options = {}) {
  if (!(root instanceof HTMLElement)) {
    throw new TypeError('createAuthDemo 需要一个页面根元素');
  }

  const onEnter = options.onEnter ?? (() => {});
  const onPulse = options.onPulse ?? (() => {});
  const initialAuthKind = options.initialAuthKind === 'code' ? 'code' : 'password';
  const entryLabel =
    typeof options.entryLabel === 'string' && options.entryLabel.trim()
      ? options.entryLabel.trim()
      : null;
  const timers = new Set();
  const listeners = [];

  const form = required('[data-role="auth-form"]');
  const identityInput = required('[data-role="identity"]');
  const secretInput = required('[data-role="secret"]');
  const identityLabel = required('[data-role="identity-label"]');
  const secretLabel = required('[data-role="secret-label"]');
  const identityError = required('[data-error-for="identity"]');
  const secretError = required('[data-error-for="secret"]');
  const liveRegion = required('[data-role="live-status"]');
  const submitButton = required('[data-role="submit"]');
  const submitLabel = required('[data-role="submit-label"]');
  const sendCodeButton = required('[data-action="send-code"]');
  const resetButton = required('[data-action="reset"]');
  const backButton = required('[data-action="back"]');
  const skipButton = required('[data-action="skip"]');
  const contactButton = required('[data-action="contact"]');
  const contactDialog = required('[data-role="contact-dialog"]');
  const closeDialogButton = required('[data-action="close-dialog"]');
  const formTitle = required('[data-role="form-title"]');
  const formIndex = required('[data-role="form-index"]');
  const demoCode = required('[data-role="demo-code"]');

  const state = {
    intent: 'login',
    identityKind: 'email',
    authKind: initialAuthKind,
    view: 'form',
    status: 'idle',
    destroyed: false,
  };

  function required(selector) {
    const element = root.querySelector(selector);
    if (!element) throw new Error(`登录原型缺少元素：${selector}`);
    return element;
  }

  function listen(target, eventName, handler) {
    target.addEventListener(eventName, handler);
    listeners.push(() => target.removeEventListener(eventName, handler));
  }

  function later(handler, delay) {
    const timer = window.setTimeout(() => {
      timers.delete(timer);
      if (!state.destroyed) handler();
    }, delay);
    timers.add(timer);
    return timer;
  }

  function clearErrors() {
    identityError.textContent = '';
    secretError.textContent = '';
    identityInput.removeAttribute('aria-invalid');
    secretInput.removeAttribute('aria-invalid');
  }

  function showError(field, message) {
    const input = field === 'identity' ? identityInput : secretInput;
    const error = field === 'identity' ? identityError : secretError;
    error.textContent = message;
    input.setAttribute('aria-invalid', 'true');
    input.focus({ preventScroll: true });
    state.status = 'error';
    root.dataset.status = state.status;
    liveRegion.textContent = message;
    onPulse('error');
  }

  function setBusy(isBusy, { unlockControls = !isBusy } = {}) {
    form.setAttribute('aria-busy', String(isBusy));
    const controls = root.querySelectorAll(
      '[data-mode-group], [data-role="identity"], [data-role="secret"], [data-role="submit"], [data-action="send-code"], [data-action="reset"], [data-action="back"], [data-action="skip"], [data-action="contact"], [data-action="close-dialog"]',
    );
    if (isBusy) controls.forEach((control) => (control.disabled = true));
    else if (unlockControls) controls.forEach((control) => (control.disabled = false));
    root.dataset.status = isBusy ? 'submitting' : state.status;
  }

  function setPressed(group, value) {
    root.querySelectorAll(`[data-mode-group="${group}"]`).forEach((button) => {
      const active = button.dataset.value === value;
      button.setAttribute('aria-pressed', String(active));
      button.dataset.active = String(active);
    });
  }

  function render() {
    root.dataset.intent = state.intent;
    root.dataset.identityKind = state.identityKind;
    root.dataset.authKind = state.authKind;
    root.dataset.view = state.view;
    root.dataset.status = state.status;

    setPressed('intent', state.intent);
    setPressed('identity', state.identityKind);
    setPressed('auth', state.authKind);

    const isEmail = state.identityKind === 'email';
    const isCode = state.authKind === 'code';
    const isReset = state.view === 'reset';
    const isRegister = state.intent === 'register';

    identityLabel.textContent = isEmail ? '邮箱地址' : '手机号码';
    identityInput.type = isEmail ? 'email' : 'tel';
    identityInput.inputMode = isEmail ? 'email' : 'numeric';
    identityInput.autocomplete = isEmail ? 'email' : 'tel';
    identityInput.placeholder = isEmail ? 'demo@wildforce.local' : '13800138000';

    secretLabel.textContent = isCode ? '验证码' : '密码';
    secretInput.type = isCode ? 'text' : 'password';
    secretInput.inputMode = isCode ? 'numeric' : 'text';
    secretInput.autocomplete = isCode ? 'one-time-code' : 'current-password';
    secretInput.placeholder = isCode ? DEMO_CODE : '至少 6 个字符';
    secretInput.maxLength = isCode ? 6 : 72;

    sendCodeButton.hidden = !isCode;
    demoCode.hidden = !isCode;
    resetButton.hidden = isReset || isRegister;
    backButton.hidden = !isReset;

    if (isReset) {
      formTitle.textContent = '重设访问方式';
      formIndex.textContent = 'RESET / 02';
      submitLabel.textContent = '验证身份';
    } else if (isRegister) {
      formTitle.textContent = '白名单注册';
      formIndex.textContent = 'REGISTER / 01';
      submitLabel.textContent = entryLabel ?? '验证资格并注册';
    } else {
      formTitle.textContent = '进入阿野';
      formIndex.textContent = 'SIGN IN / 01';
      submitLabel.textContent = entryLabel ?? '验证并进入';
    }
  }

  function validate() {
    clearErrors();
    const identity = identityInput.value.trim();
    const secret = secretInput.value.trim();

    if (!identity) {
      return { valid: false, field: 'identity', message: '请输入邮箱或手机号。' };
    }
    if (state.identityKind === 'email' && !EMAIL_PATTERN.test(identity)) {
      return { valid: false, field: 'identity', message: '邮箱格式不完整，请检查后重试。' };
    }
    if (state.identityKind === 'phone' && !PHONE_PATTERN.test(identity)) {
      return { valid: false, field: 'identity', message: '请输入 11 位中国大陆手机号。' };
    }
    if (state.intent === 'register' && !WHITELIST.has(identity)) {
      return {
        valid: false,
        field: 'identity',
        message: '该账号尚未获得内测资格，请联系管理员。',
      };
    }
    if (state.authKind === 'code' && secret !== DEMO_CODE) {
      return { valid: false, field: 'secret', message: `演示验证码为 ${DEMO_CODE}。` };
    }
    if (state.authKind === 'password' && secret.length < 6) {
      return { valid: false, field: 'secret', message: '演示密码至少需要 6 个字符。' };
    }
    return { valid: true, identity };
  }

  function chooseMode(event) {
    if (!['idle', 'error'].includes(state.status)) return;
    const button = event.currentTarget;
    const group = button.dataset.modeGroup;
    const value = button.dataset.value;

    if (group === 'intent') state.intent = value;
    if (group === 'identity' && state.identityKind !== value) {
      state.identityKind = value;
      identityInput.value = '';
    }
    if (group === 'auth') state.authKind = value;

    state.view = 'form';
    state.status = 'idle';
    secretInput.value = '';
    clearErrors();
    liveRegion.textContent = '';
    render();
    onPulse('mode');
  }

  function sendDemoCode() {
    if (!['idle', 'error'].includes(state.status)) return;
    liveRegion.textContent = `验证码已在演示环境中生成：${DEMO_CODE}。`;
    secretInput.value = DEMO_CODE;
    secretInput.focus({ preventScroll: true });
    onPulse('code');
  }

  function submit(event) {
    event.preventDefault();
    if (!['idle', 'error'].includes(state.status)) return;

    const result = validate();
    if (!result.valid) {
      showError(result.field, result.message);
      return;
    }

    const submission = {
      view: state.view,
      intent: state.intent,
      identity: result.identity,
    };

    state.status = 'submitting';
    clearErrors();
    setBusy(true);
    submitLabel.textContent = '正在核验';
    liveRegion.textContent = '正在本机模拟核验，不会发送任何数据。';
    onPulse('submit');

    later(() => {
      state.status = 'success';
      setBusy(false, { unlockControls: submission.view === 'reset' });
      root.dataset.status = state.status;
      submitLabel.textContent = submission.view === 'reset' ? '验证完成' : '身份已确认';
      liveRegion.textContent =
        submission.view === 'reset'
          ? '身份已验证。正式版本下一步将设置新密码；本原型不会修改任何凭证。'
          : '身份已确认，正在进入。';
      onPulse('success');
      if (submission.view === 'reset') return;
      later(() => {
        onEnter({
          mode: 'account',
          intent: submission.intent,
          identity: submission.identity,
        });
      }, 420);
    }, 700);
  }

  function skip() {
    if (!['idle', 'error'].includes(state.status)) return;
    state.status = 'submitting';
    setBusy(true);
    liveRegion.textContent = '将以游客身份继续，本次不会建立云端账号。';
    onPulse('skip');
    later(() => {
      state.status = 'success';
      setBusy(false, { unlockControls: false });
      root.dataset.status = state.status;
      onEnter({ mode: 'guest' });
    }, 420);
  }

  function openReset() {
    if (!['idle', 'error'].includes(state.status)) return;
    state.view = 'reset';
    state.intent = 'login';
    state.authKind = 'code';
    state.status = 'idle';
    secretInput.value = '';
    clearErrors();
    render();
    liveRegion.textContent = `使用邮箱或手机号及演示验证码 ${DEMO_CODE} 验证身份。`;
    identityInput.focus({ preventScroll: true });
    onPulse('mode');
  }

  function closeReset() {
    if (state.status === 'submitting') return;
    state.view = 'form';
    state.status = 'idle';
    secretInput.value = '';
    clearErrors();
    render();
    identityInput.focus({ preventScroll: true });
    onPulse('mode');
  }

  function openContact() {
    if (!['idle', 'error'].includes(state.status)) return;
    if (typeof contactDialog.showModal === 'function') {
      contactDialog.showModal();
    } else {
      contactDialog.setAttribute('open', '');
    }
    onPulse('contact');
  }

  function closeContact() {
    if (typeof contactDialog.close === 'function') contactDialog.close();
    else contactDialog.removeAttribute('open');
    contactButton.focus({ preventScroll: true });
  }

  root.querySelectorAll('[data-mode-group]').forEach((button) => {
    listen(button, 'click', chooseMode);
  });
  listen(form, 'submit', submit);
  listen(sendCodeButton, 'click', sendDemoCode);
  listen(skipButton, 'click', skip);
  listen(resetButton, 'click', openReset);
  listen(backButton, 'click', closeReset);
  listen(contactButton, 'click', openContact);
  listen(closeDialogButton, 'click', closeContact);
  listen(contactDialog, 'click', (event) => {
    if (event.target === contactDialog) closeContact();
  });
  listen(contactDialog, 'cancel', (event) => {
    event.preventDefault();
    closeContact();
  });

  render();

  return {
    destroy() {
      state.destroyed = true;
      timers.forEach((timer) => window.clearTimeout(timer));
      timers.clear();
      listeners.splice(0).forEach((remove) => remove());
    },
  };
}
