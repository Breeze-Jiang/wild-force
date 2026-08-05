'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ContactDialog } from './contact-dialog';
import type {
  AuthIntent,
  AuthMethod,
  IdentityChannel,
  MockAuthErrors,
} from './contracts';
import { validateMockAuth } from './contracts';
import styles from './login-experience.module.css';

const AUTH_INTENTS: AuthIntent[] = ['login', 'register'];
const IDENTITY_CHANNELS: IdentityChannel[] = ['email', 'phone'];
const AUTH_METHODS: AuthMethod[] = ['password', 'code'];

export function LoginExperience() {
  const router = useRouter();
  const identifierRef = useRef<HTMLInputElement>(null);
  const secretRef = useRef<HTMLInputElement>(null);
  const contactButtonRef = useRef<HTMLButtonElement>(null);
  const [intent, setIntent] = useState<AuthIntent>('login');
  const [channel, setChannel] = useState<IdentityChannel>('email');
  const [method, setMethod] = useState<AuthMethod>('code');
  const [identifier, setIdentifier] = useState('');
  const [secret, setSecret] = useState('');
  const [errors, setErrors] = useState<MockAuthErrors>({});
  const [status, setStatus] = useState('');
  const [contactOpen, setContactOpen] = useState(false);

  const identifierLabel = channel === 'email' ? '邮箱地址' : '手机号码';
  const secretLabel = method === 'code' ? '验证码' : '密码';

  function resetErrors() {
    setErrors({});
    setStatus('');
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = validateMockAuth({
      intent,
      channel,
      method,
      identifier,
      secret,
    });

    if (!result.ok) {
      setErrors(result.errors);
      if (result.errors.identifier) identifierRef.current?.focus();
      else if (result.errors.secret) secretRef.current?.focus();
      return;
    }

    setErrors({});
    router.push('/chat?identity=account');
  }

  function closeContactDialog() {
    setContactOpen(false);
    window.setTimeout(() => contactButtonRef.current?.focus(), 0);
  }

  return (
    <section className={styles.auth} aria-labelledby="auth-title">
      <aside className={styles.manifesto} aria-label="野性力量宣言">
        <p>THE INNER FRONTIER / 内在边界</p>
        <h2>
          AWAKEN
          <br />
          THE FORCE
          <br />
          WITHIN
        </h2>
        <p>
          让证据穿过噪音。
          <br />
          和阿野一起，更清楚地训练。
        </p>
        <small>WILD FORCE · EST. 2026</small>
      </aside>

      <div className={styles.panel}>
        <header>
          <p>SIGN IN / 01 · ENTER THE WILD</p>
          <h1 id="auth-title">进入野性力量</h1>
          <p className={styles.notice}>内测交互演示，不会发送短信或邮件。</p>
        </header>

        <div className={styles.switches} aria-label="登录或注册">
          {AUTH_INTENTS.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={intent === value}
              onClick={() => {
                setIntent(value);
                resetErrors();
              }}
            >
              {value === 'login' ? '登录' : '白名单注册'}
            </button>
          ))}
        </div>

        <form onSubmit={submit} noValidate>
          <fieldset>
            <legend>账号类型</legend>
            <div className={styles.switches}>
              {IDENTITY_CHANNELS.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={channel === value}
                  onClick={() => {
                    setChannel(value);
                    setIdentifier('');
                    resetErrors();
                  }}
                >
                  {value === 'email' ? '邮箱' : '手机号'}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend>验证方式</legend>
            <div className={styles.switches}>
              {AUTH_METHODS.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={method === value}
                  onClick={() => {
                    setMethod(value);
                    setSecret('');
                    resetErrors();
                  }}
                >
                  {value === 'password' ? '密码' : '验证码'}
                </button>
              ))}
            </div>
          </fieldset>

          <label htmlFor="login-identifier">{identifierLabel}</label>
          <input
            id="login-identifier"
            ref={identifierRef}
            value={identifier}
            autoComplete="off"
            aria-invalid={Boolean(errors.identifier)}
            aria-describedby="identifier-error"
            onChange={(event) => setIdentifier(event.target.value)}
          />
          <p id="identifier-error" className={styles.error} role="alert">
            {errors.identifier}
          </p>

          <label htmlFor="login-secret">{secretLabel}</label>
          <div className={styles.secretRow}>
            <input
              id="login-secret"
              ref={secretRef}
              type={method === 'password' ? 'password' : 'text'}
              value={secret}
              autoComplete="off"
              aria-invalid={Boolean(errors.secret)}
              aria-describedby={
                method === 'code' ? 'secret-error demo-code' : 'secret-error'
              }
              onChange={(event) => setSecret(event.target.value)}
            />
            {method === 'code' ? (
              <button
                type="button"
                onClick={() => {
                  setSecret('246810');
                  setStatus('演示验证码已填入');
                }}
              >
                获取演示码
              </button>
            ) : null}
          </div>
          <p id="secret-error" className={styles.error} role="alert">
            {errors.secret}
          </p>
          {method === 'code' ? (
            <p id="demo-code" className={styles.demoCode}>
              演示验证码 <strong>246810</strong>
            </p>
          ) : null}

          <p className={styles.persistence}>
            游客对话不保存 · 登录后保存将在后续真实认证切片接入
          </p>
          <button className={styles.submit} type="submit">
            {intent === 'login' ? '进入阿野' : '申请并进入'}
            <span aria-hidden="true">↗</span>
          </button>
          <p className={styles.status} aria-live="polite">
            {status}
          </p>
        </form>

        <button
          className={styles.guest}
          type="button"
          onClick={() => router.push('/chat?identity=guest')}
        >
          游客体验 <span aria-hidden="true">本次对话不保存 →</span>
        </button>
        <button
          ref={contactButtonRef}
          className={styles.contact}
          type="button"
          onClick={() => setContactOpen(true)}
        >
          未在白名单？联系管理员
        </button>
        <ContactDialog open={contactOpen} onClose={closeContactDialog} />
      </div>
    </section>
  );
}
