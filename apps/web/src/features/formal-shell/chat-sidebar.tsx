'use client';

import { useEffect, useRef } from 'react';
import type { IdentityMode } from './contracts';
import { trapFocus } from './focus-trap';
import styles from './chat-welcome.module.css';

type ChatSidebarProps = {
  identity: IdentityMode;
  collapsed: boolean;
  mobileOpen: boolean;
  onCollapse: () => void;
  onCloseMobile: () => void;
  onNewChat: () => void;
};

export function ChatSidebar({
  identity,
  collapsed,
  mobileOpen,
  onCollapse,
  onCloseMobile,
  onNewChat,
}: ChatSidebarProps) {
  const asideRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!mobileOpen) return;

    const aside = asideRef.current;
    const closeButton = aside?.querySelector<HTMLElement>(
      '[data-drawer-close]',
    );
    closeButton?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onCloseMobile();
      else if (aside) trapFocus(aside, event);
    }

    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const toggleLabel = mobileOpen
    ? '关闭会话栏'
    : collapsed
      ? '展开会话栏'
      : '收起会话栏';

  return (
    <>
      <aside
        ref={asideRef}
        id="chat-sidebar"
        className={styles.sidebar}
        data-collapsed={collapsed}
        data-mobile-open={mobileOpen}
        aria-label="会话历史"
        role={mobileOpen ? 'dialog' : undefined}
        aria-modal={mobileOpen || undefined}
      >
        <header className={styles.sidebarHeader}>
          <span className={styles.brandMark} aria-hidden="true">
            WF
          </span>
          <span className={styles.brandCopy}>
            <b>WILD FORCE</b>
            <small>阿野</small>
          </span>
          <button
            type="button"
            data-drawer-close
            aria-label={toggleLabel}
            onClick={mobileOpen ? onCloseMobile : onCollapse}
          >
            {mobileOpen ? '×' : collapsed ? '→' : '←'}
          </button>
        </header>

        <button
          type="button"
          className={styles.newChat}
          onClick={onNewChat}
        >
          <span aria-hidden="true">＋</span>
          <span>新建对话</span>
        </button>

        {identity === 'account' ? (
          <nav className={styles.history} aria-label="演示会话">
            <p>TODAY / 今天</p>
            <button type="button">
              <span>新手训练频率</span>
              <small>演示历史 · 不代表云端已保存</small>
            </button>
          </nav>
        ) : (
          <p className={styles.guestNote}>临时会话 · 不保存历史</p>
        )}

        <footer className={styles.sidebarAccount}>
          <span>AY</span>
          <span>{identity === 'account' ? '已登录演示' : '游客演示'}</span>
        </footer>
      </aside>

      {mobileOpen ? (
        <button
          type="button"
          className={styles.backdrop}
          aria-label="关闭会话栏"
          onClick={onCloseMobile}
        />
      ) : null}
    </>
  );
}
