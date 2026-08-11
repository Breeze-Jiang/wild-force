'use client';

import { useEffect, useRef, useState } from 'react';
import type { IdentityMode } from './contracts';
import { trapFocus } from './focus-trap';
import styles from './chat-welcome.module.css';
import type { ConversationRecord } from '@wild-force/contracts/history';

type ChatSidebarProps = {
  identity: IdentityMode;
  collapsed: boolean;
  mobileOpen: boolean;
  onCollapse: () => void;
  onCloseMobile: () => void;
  onNewChat: () => void;
  conversations?: readonly ConversationRecord[];
  historyMode?: 'guest' | 'loading' | 'demo' | 'remote-readonly' | 'error';
  historyMessage?: string;
  exportingHistory?: boolean;
  exportAnnouncement?: string;
  onRetryHistory?: () => void;
  onRenameConversation?: (conversationId: string, title: string) => void;
  onDeleteConversation?: (conversationId: string) => void;
  onExportHistory?: () => void;
};

export function ChatSidebar({
  identity,
  collapsed,
  mobileOpen,
  onCollapse,
  onCloseMobile,
  onNewChat,
  conversations = [],
  historyMode = identity === 'account' ? 'loading' : 'guest',
  historyMessage = '',
  exportingHistory = false,
  exportAnnouncement = '',
  onRetryHistory,
  onRenameConversation,
  onDeleteConversation,
  onExportHistory,
}: ChatSidebarProps) {
  const asideRef = useRef<HTMLElement>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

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
  const isDemoHistory = historyMode === 'demo';
  const isRemoteHistory = historyMode === 'remote-readonly';
  const historyReady = isDemoHistory || isRemoteHistory;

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

        <div className={styles.sidebarTools}>
          <button
            type="button"
            className={styles.newChat}
            onClick={onNewChat}
          >
            <span aria-hidden="true">＋</span>
            <span>新建对话</span>
          </button>
          {identity === 'account' && isDemoHistory && onExportHistory ? (
            <button
              type="button"
              className={styles.exportHistory}
              disabled={exportingHistory}
              onClick={onExportHistory}
            >
              <span aria-hidden="true">↓</span>
              <span>{exportingHistory ? '正在导出…' : '导出历史'}</span>
            </button>
          ) : null}
          {exportAnnouncement ? (
            <p className={styles.exportStatus} role="status" aria-live="polite">
              {exportAnnouncement}
            </p>
          ) : null}
        </div>

        {identity === 'account' ? (
          <nav
            className={styles.history}
            aria-label={isDemoHistory ? '演示会话' : '账号会话'}
          >
            <p>TODAY / 今天</p>
            {historyMode === 'loading' ? <p>正在读取账号历史…</p> : null}
            {historyMode === 'error' ? (
              <>
                <p>{historyMessage || '账号历史暂时无法读取，请稍后重试。'}</p>
                <button
                  type="button"
                  className={styles.exportHistory}
                  onClick={onRetryHistory}
                >
                  重新读取历史
                </button>
              </>
            ) : null}
            {historyReady && conversations.length === 0 ? (
              <p>{isRemoteHistory ? '暂无云端历史' : '暂无演示历史'}</p>
            ) : null}
            {historyReady
              ? conversations.map((conversation) => (
                  <div className={styles.historyItem} key={conversation.conversationId}>
                    {isDemoHistory && editingId === conversation.conversationId ? (
                      <form
                        className={styles.historyEditor}
                        onSubmit={(event) => {
                          event.preventDefault();
                          const title = editingTitle.trim();
                          if (!title) return;
                          onRenameConversation?.(conversation.conversationId, title);
                          setEditingId(null);
                        }}
                      >
                        <label className="sr-only" htmlFor={`rename-${conversation.conversationId}`}>
                          会话名称
                        </label>
                        <input
                          id={`rename-${conversation.conversationId}`}
                          value={editingTitle}
                          maxLength={200}
                          onChange={(event) => setEditingTitle(event.target.value)}
                        />
                        <button type="submit">保存</button>
                        <button type="button" onClick={() => setEditingId(null)}>
                          取消
                        </button>
                      </form>
                    ) : (
                      <>
                        <button
                          className={styles.historySelect}
                          type="button"
                          data-conversation-title={conversation.title}
                        >
                          <span>{conversation.title}</span>
                          <small>
                            <span>
                              {isRemoteHistory
                                ? '云端历史 · 当前只读'
                                : '本地演示历史 · 不代表云端已保存'}
                            </span>
                            <span aria-label={`${conversation.turns.length} 条问答`}>
                              {conversation.turns.length} 条问答
                            </span>
                          </small>
                        </button>
                        {isDemoHistory ? (
                          <div className={styles.historyActions} aria-label={`${conversation.title} 操作`}>
                            <button
                              type="button"
                              aria-label={`重命名 ${conversation.title}`}
                              onClick={() => {
                                setConfirmDeleteId(null);
                                setEditingId(conversation.conversationId);
                                setEditingTitle(conversation.title);
                              }}
                            >
                              重命名
                            </button>
                            <button
                              type="button"
                              aria-label={`删除 ${conversation.title}`}
                              onClick={() => {
                                setEditingId(null);
                                setConfirmDeleteId(conversation.conversationId);
                              }}
                            >
                              删除
                            </button>
                          </div>
                        ) : null}
                        {isDemoHistory && confirmDeleteId === conversation.conversationId ? (
                          <div className={styles.historyConfirm} role="alertdialog" aria-label="确认删除会话">
                            <span>删除后将从演示历史中移除。</span>
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteConversation?.(conversation.conversationId);
                                setConfirmDeleteId(null);
                              }}
                            >
                              确认删除
                            </button>
                            <button type="button" onClick={() => setConfirmDeleteId(null)}>
                              取消删除
                            </button>
                          </div>
                        ) : null}
                      </>
                    )}
                  </div>
                ))
              : null}
          </nav>
        ) : (
          <p className={styles.guestNote}>临时会话 · 不保存历史</p>
        )}

        <footer className={styles.sidebarAccount}>
          <span>AY</span>
          <span>
            {identity !== 'account'
              ? '游客演示'
              : isRemoteHistory
                ? '已登录 · 云端历史只读'
                : isDemoHistory
                  ? '已登录演示'
                  : '正在核验账号'}
          </span>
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
