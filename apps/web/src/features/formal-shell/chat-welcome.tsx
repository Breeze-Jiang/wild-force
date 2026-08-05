'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useRef, useState } from 'react';
import { ChatComposer } from './chat-composer';
import { ChatSidebar } from './chat-sidebar';
import { ChatTranscript } from './chat-transcript';
import type { IdentityMode } from './contracts';
import styles from './chat-welcome.module.css';
import { useDemoAnswer } from './use-demo-answer';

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
  const answer = useDemoAnswer({ failFirstRequest });

  const closeMobile = useCallback(() => {
    setMobileOpen(false);
    window.setTimeout(() => mobileToggleRef.current?.focus(), 0);
  }, []);

  function resetConversation() {
    answer.reset();
    setInput('');
    closeMobile();
    inputRef.current?.focus();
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

          <ChatTranscript
            state={answer.state}
            onSelectPrompt={(question) => {
              setInput(question);
              inputRef.current?.focus();
            }}
            onRetry={answer.retry}
          />

          <ChatComposer
            ref={inputRef}
            value={input}
            generating={answer.state.status === 'generating'}
            announcement={answer.announcement}
            onChange={setInput}
            onSupportedSubmit={answer.start}
            onStop={answer.stop}
          />
        </section>
      </div>
    </main>
  );
}
