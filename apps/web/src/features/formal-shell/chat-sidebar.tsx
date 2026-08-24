'use client';

import { useState } from 'react';
import type { IdentityMode } from './contracts';
import styles from './chat-welcome.module.css';
import type { ConversationRecord } from '@wild-force/contracts/history';
import { Button } from '../../components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '../../components/ui/alert-dialog';
import { Input } from '../../components/ui/input';
import { Sheet, SheetContent } from '../../components/ui/sheet';

type ChatSidebarProps = {
  identity: IdentityMode;
  collapsed: boolean;
  mobileOpen: boolean;
  onCollapse: () => void;
  onCloseMobile: () => void;
  onNewChat: () => void;
  conversations?: readonly ConversationRecord[];
  historyMode?: 'guest' | 'loading' | 'demo' | 'remote-writable' | 'error';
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
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const toggleLabel = mobileOpen
    ? '关闭会话栏'
    : collapsed
      ? '展开会话栏'
      : '收起会话栏';
  const isDemoHistory = historyMode === 'demo';
  const isRemoteHistory = historyMode === 'remote-writable';
  const historyReady = isDemoHistory || isRemoteHistory;

  const sidebar = (
      <aside
        id="chat-sidebar"
        className={styles.sidebar}
        data-collapsed={collapsed}
        data-mobile-open={mobileOpen}
        aria-label="会话历史"
      >
        <header className={styles.sidebarHeader}>
          <span className={styles.brandMark} aria-hidden="true">
            WF
          </span>
          <span className={styles.brandCopy}>
            <b>WILD FORCE</b>
            <small>阿野</small>
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className={styles.sidebarToggle}
            data-drawer-close
            aria-label={toggleLabel}
            title={toggleLabel}
            onClick={mobileOpen ? onCloseMobile : onCollapse}
          >
            {mobileOpen ? '×' : collapsed ? '→' : '←'}
          </Button>
        </header>

        <div className={styles.sidebarTools}>
          <Button
            type="button"
            variant="outline"
            className={styles.newChat}
            onClick={onNewChat}
          >
            <span aria-hidden="true">＋</span>
            <span>新建对话</span>
          </Button>
          {identity === 'account' && isDemoHistory && onExportHistory ? (
            <Button
              type="button"
              variant="ghost"
              className={styles.exportHistory}
              disabled={exportingHistory}
              onClick={onExportHistory}
            >
              <span aria-hidden="true">↓</span>
              <span>{exportingHistory ? '正在导出…' : '导出历史'}</span>
            </Button>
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
                <Button
                  type="button"
                  variant="ghost"
                  className={styles.exportHistory}
                  onClick={onRetryHistory}
                >
                  重新读取历史
                </Button>
              </>
            ) : null}
            {historyReady && conversations.length === 0 ? (
              <p>{isRemoteHistory ? '暂无云端历史' : '暂无演示历史'}</p>
            ) : null}
            {historyReady
              ? conversations.map((conversation) => (
                  <div className={styles.historyItem} key={conversation.conversationId}>
                    {historyReady && editingId === conversation.conversationId ? (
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
                        <Input
                          id={`rename-${conversation.conversationId}`}
                          value={editingTitle}
                          maxLength={200}
                          onChange={(event) => setEditingTitle(event.target.value)}
                        />
                        <Button type="submit" variant="primary" size="sm">保存</Button>
                        <Button type="button" variant="ghost" size="sm" onClick={() => setEditingId(null)}>
                          取消
                        </Button>
                      </form>
                    ) : (
                      <>
                        <Button
                          className={styles.historySelect}
                          variant="ghost"
                          type="button"
                          data-conversation-title={conversation.title}
                          data-conversation-id={conversation.conversationId}
                        >
                          <span>{conversation.title}</span>
                          <small>
                            <span>
                              {isRemoteHistory
                                ? '云端历史 · 已保存'
                                : '本地演示历史 · 不代表云端已保存'}
                            </span>
                            <span aria-label={`${conversation.turns.length} 条问答`}>
                              {conversation.turns.length} 条问答
                            </span>
                          </small>
                        </Button>
                        {historyReady ? (
                          <div className={styles.historyActions} aria-label={`${conversation.title} 操作`}>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              aria-label={`重命名 ${conversation.title}`}
                              className={styles.historyAction}
                              onClick={() => {
                                setConfirmDeleteId(null);
                                setEditingId(conversation.conversationId);
                                setEditingTitle(conversation.title);
                              }}
                            >
                              重命名
                            </Button>
                            <AlertDialog
                              open={confirmDeleteId === conversation.conversationId}
                              onOpenChange={(open) => {
                                setConfirmDeleteId(open ? conversation.conversationId : null);
                              }}
                            >
                              <AlertDialogTrigger asChild>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  aria-label={`删除 ${conversation.title}`}
                                  className={styles.historyAction}
                                  onClick={() => setEditingId(null)}
                                >
                                  删除
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>确认删除会话</AlertDialogTitle>
                                  <AlertDialogDescription>
                                    {isRemoteHistory ? '删除后将立即无法正常访问。' : '删除后将从演示历史中移除。'}
                                  </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel asChild><Button type="button" variant="ghost">取消删除</Button></AlertDialogCancel>
                                  <AlertDialogAction asChild><Button type="button" variant="danger" onClick={() => { onDeleteConversation?.(conversation.conversationId); setConfirmDeleteId(null); }}>确认删除</Button></AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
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
                ? '已登录 · 云端历史'
                : isDemoHistory
                  ? '已登录演示'
                  : '正在核验账号'}
          </span>
        </footer>
      </aside>
  );

  return mobileOpen ? (
    <Sheet open onOpenChange={(open) => { if (!open) onCloseMobile(); }}>
      <SheetContent
        side="left"
        className={styles.sheetSidebar}
        data-mobile-open="true"
        aria-label="会话历史"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          window.setTimeout(() => document.querySelector<HTMLElement>('#chat-sidebar [data-drawer-close]')?.focus(), 0);
        }}
      >
        {sidebar}
      </SheetContent>
    </Sheet>
  ) : sidebar;
}
