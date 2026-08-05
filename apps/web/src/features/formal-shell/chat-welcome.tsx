'use client';

import { DEMO_CHAT_QUESTION } from '@wild-force/contracts/demo-chat';
import { useRouter } from 'next/navigation';
import { useCallback, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ChatSidebar } from './chat-sidebar';
import type { IdentityMode } from './contracts';
import styles from './chat-welcome.module.css';
import { useDemoAnswer } from './use-demo-answer';

const PROMPTS = [
  ['训练频率', DEMO_CHAT_QUESTION],
  ['动作误区', '深蹲时膝盖到底能不能超过脚尖？'],
  ['基础饮食', '力量训练后一定要喝蛋白粉吗？'],
  ['观点核验', '帮我比较两个互相矛盾的健身说法。'],
] as const;

export function ChatWelcome({
  identity,
  failFirstRequest,
}: {
  identity: IdentityMode;
  failFirstRequest: boolean;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const mobileToggleRef = useRef<HTMLButtonElement>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [input, setInput] = useState('');
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const answer = useDemoAnswer({ failFirstRequest });

  const closeMobile = useCallback(() => {
    setMobileOpen(false);
    window.setTimeout(() => mobileToggleRef.current?.focus(), 0);
  }, []);

  function resetConversation() {
    answer.reset();
    setInput('');
    setError('');
    setStatus('');
    closeMobile();
    inputRef.current?.focus();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const question = input.trim();
    if (!question) {
      setError('请先输入一个健身问题');
      setStatus('');
      inputRef.current?.focus();
      return;
    }
    if (question !== DEMO_CHAT_QUESTION) {
      setError('');
      setStatus('问答服务将在下一切片接入');
      return;
    }

    setError('');
    setStatus('');
    answer.start(DEMO_CHAT_QUESTION);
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

          {answer.state.status === 'idle' ? (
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
          ) : (
            <div className={styles.welcome}>
              <section data-user-question>
                <p>QUESTION / 01</p>
                <h1>{answer.state.question}</h1>
              </section>
              <section
                data-answer
                data-answer-status={answer.state.status}
                aria-label="阿野演示回答"
              >
                <p>AYE / DEMO RESPONSE</p>
                {answer.state.blocks.map((block) => (
                  <div key={block.id} data-answer-block={block.id}>
                    {block.title ? <h2>{block.title}</h2> : null}
                    {block.paragraphs.map((paragraph) => (
                      <p key={paragraph}>{paragraph}</p>
                    ))}
                    {block.bullets.length > 0 ? (
                      <ul>
                        {block.bullets.map((bullet) => (
                          <li key={bullet}>{bullet}</li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                ))}
                {answer.state.status === 'stopped' ||
                answer.state.status === 'failed' ? (
                  <button type="button" onClick={answer.retry}>
                    重新尝试
                  </button>
                ) : null}
              </section>
            </div>
          )}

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
              disabled={answer.state.status === 'generating'}
              onChange={(event) => {
                setInput(event.target.value);
                setError('');
                setStatus('');
              }}
            />
            {answer.state.status === 'generating' ? (
              <button
                type="button"
                onClick={(event) => {
                  event.preventDefault();
                  answer.stop();
                }}
              >
                停止生成
              </button>
            ) : (
              <button type="submit">发送</button>
            )}
            <p id="composer-error" className={styles.error} role="alert">
              {error}
            </p>
            <p id="composer-status" className={styles.status} role="status">
              {status || answer.announcement}
            </p>
          </form>
        </section>
      </div>
    </main>
  );
}
