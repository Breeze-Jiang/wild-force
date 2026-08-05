'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ChatSidebar } from './chat-sidebar';
import type { IdentityMode } from './contracts';
import styles from './chat-welcome.module.css';

const PROMPTS = [
  ['训练频率', '新手一周练几次力量训练合适？'],
  ['动作误区', '深蹲时膝盖到底能不能超过脚尖？'],
  ['基础饮食', '力量训练后一定要喝蛋白粉吗？'],
  ['观点核验', '帮我比较两个互相矛盾的健身说法。'],
] as const;

export function ChatWelcome({ identity }: { identity: IdentityMode }) {
  const router = useRouter();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const mobileToggleRef = useRef<HTMLButtonElement>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [input, setInput] = useState('');
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');

  const closeMobile = useCallback(() => {
    setMobileOpen(false);
    window.setTimeout(() => mobileToggleRef.current?.focus(), 0);
  }, []);

  function resetConversation() {
    setInput('');
    setError('');
    setStatus('');
    closeMobile();
    inputRef.current?.focus();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!input.trim()) {
      setError('请先输入一个健身问题');
      setStatus('');
      inputRef.current?.focus();
      return;
    }

    setError('');
    setStatus('问答服务将在下一切片接入');
  }

  return (
    <main
      className={styles.shell}
      data-sidebar-state={collapsed ? 'collapsed' : 'expanded'}
    >
      <a className={styles.skipLink} href="#chat-main">
        跳到聊天内容
      </a>
      <p className={styles.demoNote}>
        本地界面演示 · 不连接真实账号、知识库或云端历史
      </p>

      <div className={styles.body}>
        <ChatSidebar
          identity={identity}
          collapsed={collapsed}
          mobileOpen={mobileOpen}
          onCollapse={() => setCollapsed((value) => !value)}
          onCloseMobile={closeMobile}
          onNewChat={resetConversation}
        />

        <section
          id="chat-main"
          className={styles.workspace}
          tabIndex={-1}
          inert={mobileOpen ? true : undefined}
        >
          <header className={styles.topbar}>
            <button
              ref={mobileToggleRef}
              className={styles.mobileToggle}
              type="button"
              aria-controls="chat-sidebar"
              aria-expanded={mobileOpen}
              onClick={() => {
                setCollapsed(false);
                setMobileOpen(true);
              }}
            >
              会话
            </button>
            <div>
              <b>KNOWLEDGE MODE</b>
              <small>已审核知识优先 · 尚未接入</small>
            </div>
            {identity === 'account' ? (
              <button type="button" onClick={() => router.push('/login')}>
                退出登录演示
              </button>
            ) : (
              <span>游客对话不会保存</span>
            )}
          </header>

          <div className={styles.welcome}>
            <p>ASK. VERIFY. MOVE.</p>
            <h1>今天想弄明白什么？</h1>
            <div className={styles.prompts} aria-label="推荐问题">
              {PROMPTS.map(([label, question]) => (
                <button
                  key={question}
                  type="button"
                  onClick={() => {
                    setInput(question);
                    setError('');
                    setStatus('');
                    inputRef.current?.focus();
                  }}
                >
                  <span>{label}</span>
                  <b>{question}</b>
                  <i aria-hidden="true">↗</i>
                </button>
              ))}
            </div>
          </div>

          <form className={styles.composer} onSubmit={submit}>
            <label className="sr-only" htmlFor="chat-input">
              向阿野提问
            </label>
            <textarea
              id="chat-input"
              ref={inputRef}
              value={input}
              placeholder="输入你的健身问题"
              rows={2}
              aria-describedby="composer-error composer-status"
              onChange={(event) => {
                setInput(event.target.value);
                setError('');
                setStatus('');
              }}
            />
            <button type="submit">发送</button>
            <p id="composer-error" className={styles.error} role="alert">
              {error}
            </p>
            <p id="composer-status" className={styles.status} role="status">
              {status}
            </p>
          </form>
        </section>
      </div>
    </main>
  );
}
