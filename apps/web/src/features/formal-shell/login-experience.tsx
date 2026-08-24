'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ContactDialog } from './contact-dialog';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import type {
  AuthIntent,
  AuthMethod,
  IdentityChannel,
  MockAuthErrors,
} from './contracts';
import { validateMockAuth } from './contracts';
import styles from './login-experience.module.css';
import { ensureDemoAccountSession } from './demo-account-runtime';
import { probeAuthRuntime, submitEmailPasswordAuth } from './auth-client';

const AUTH_INTENTS: AuthIntent[] = ['login', 'register'];
const IDENTITY_CHANNELS: IdentityChannel[] = ['email', 'phone'];
const AUTH_METHODS: AuthMethod[] = ['password', 'code'];

export function LoginExperience() {
  const router = useRouter();
  const authRef = useRef<HTMLElement>(null);
  const identifierRef = useRef<HTMLInputElement>(null);
  const secretRef = useRef<HTMLInputElement>(null);
  const [intent, setIntent] = useState<AuthIntent>('login');
  const [channel, setChannel] = useState<IdentityChannel>('email');
  const [method, setMethod] = useState<AuthMethod>('code');
  const [identifier, setIdentifier] = useState('');
  const [secret, setSecret] = useState('');
  const [errors, setErrors] = useState<MockAuthErrors>({});
  const [status, setStatus] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);

  useEffect(() => {
    const node = authRef.current;
    if (!node || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    function onPointerMove(event: PointerEvent) {
      if (!node) return;
      const rect = node.getBoundingClientRect();
      const x = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
      const y = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
      node.style.setProperty('--pointer-x', x.toFixed(3));
      node.style.setProperty('--pointer-y', y.toFixed(3));
    }

    node.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => node.removeEventListener('pointermove', onPointerMove);
  }, []);

  const identifierLabel = channel === 'email' ? '邮箱地址' : '手机号码';
  const secretLabel = method === 'code' ? '验证码' : '密码';

  function resetErrors() {
    setErrors({});
    setStatus('');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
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
    setSubmitting(true);

    const enterDemoSession = async (reason: string) => {
      setStatus(reason);
      try {
        await ensureDemoAccountSession();
        router.push('/chat?identity=account');
      } catch {
        setSubmitting(false);
        setStatus('演示会话暂时不可用，请稍后重试');
      }
    };

    try {
      if (channel === 'email' && method === 'password') {
        const result = await submitEmailPasswordAuth({
          intent,
          email: identifier,
          password: secret,
        });

        if (result.ok) {
          router.push('/chat?identity=account');
          return;
        }

        if (result.code === 'unavailable') {
          await enterDemoSession('本地认证未配置，当前进入本地演示…');
          return;
        }

        setSubmitting(false);
        setStatus(result.message);
        if (result.code === 'not-allowlisted') {
          identifierRef.current?.focus();
        } else if (result.code === 'invalid-credentials') {
          secretRef.current?.focus();
        }
        return;
      }

      // Code-based and phone flows remain explicit demo paths until their providers are wired.
      if (method === 'code') {
        await enterDemoSession('验证码认证未配置，当前进入本地演示…');
        return;
      }

      const runtime = await probeAuthRuntime();
      if (runtime.available) {
        setSubmitting(false);
        setStatus('当前真实认证方式尚未接入，请使用邮箱 + 密码。');
        identifierRef.current?.focus();
        return;
      }

      if (runtime.code === 'unavailable') {
        await enterDemoSession('真实认证未配置，当前进入本地演示…');
        return;
      }

      setSubmitting(false);
      setStatus('认证服务暂时不可用，请稍后重试。');
      identifierRef.current?.focus();
    } catch {
      setSubmitting(false);
      setStatus('认证服务暂时不可用，请稍后重试。');
      identifierRef.current?.focus();
    }
  }

  function closeContactDialog() {
    setContactOpen(false);
  }

  return (
    <section
      ref={authRef}
      className={styles.auth}
      aria-labelledby="auth-title"
      data-submitting={submitting}
      data-intent={intent}
      data-channel={channel}
      data-method={method}
    >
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
          <p className={styles.notice}>
            内测交互演示；邮箱密码按本地配置接入认证，手机号与验证码仍未接入。
          </p>
        </header>

        <div className={styles.switches} aria-label="登录或注册">
          {AUTH_INTENTS.map((value) => (
            <Button
              key={value}
              type="button"
              variant="ghost"
              className={styles.switch}
              aria-pressed={intent === value}
              onClick={() => {
                setIntent(value);
                resetErrors();
              }}
            >
              {value === 'login' ? '登录' : '白名单注册'}
            </Button>
          ))}
        </div>

        <form onSubmit={submit} noValidate>
          <fieldset>
            <legend>账号类型</legend>
            <div className={styles.switches}>
              {IDENTITY_CHANNELS.map((value) => (
                <Button
                  key={value}
                  type="button"
                  variant="ghost"
                  className={styles.switch}
                  aria-pressed={channel === value}
                  onClick={() => {
                    setChannel(value);
                    setIdentifier('');
                    resetErrors();
                  }}
                >
                  {value === 'email' ? '邮箱' : '手机号'}
                </Button>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend>验证方式</legend>
            <div className={styles.switches}>
              {AUTH_METHODS.map((value) => (
                <Button
                  key={value}
                  type="button"
                  variant="ghost"
                  className={styles.switch}
                  aria-pressed={method === value}
                  onClick={() => {
                    setMethod(value);
                    setSecret('');
                    resetErrors();
                  }}
                >
                  {value === 'password' ? '密码' : '验证码'}
                </Button>
              ))}
            </div>
          </fieldset>

          <label htmlFor="login-identifier">{identifierLabel}</label>
          <Input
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
            <Input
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
              <Button
                type="button"
                variant="outline"
                size="sm"
                className={styles.codeButton}
                onClick={() => {
                  setSecret('246810');
                  setStatus('演示验证码已填入');
                }}
              >
                获取演示码
              </Button>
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
          <Button className={styles.submit} variant="primary" type="submit" disabled={submitting}>
            {intent === 'login' ? '进入阿野' : '申请并进入'}
            <span aria-hidden="true">↗</span>
          </Button>
          <p className={styles.status} aria-live="polite">
            {status}
          </p>
        </form>

        <Button className={styles.guest} variant="outline" type="button" onClick={() => router.push('/chat?identity=guest')}>
          游客体验 <span aria-hidden="true">本次对话不保存 →</span>
        </Button>
        <ContactDialog open={contactOpen} onClose={closeContactDialog}>
          <Button className={styles.contact} variant="ghost" type="button" onClick={() => setContactOpen(true)}>
            未在白名单？联系管理员
          </Button>
        </ContactDialog>
      </div>
    </section>
  );
}
