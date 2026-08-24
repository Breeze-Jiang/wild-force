'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChatComposer } from './chat-composer';
import { ChatSidebar } from './chat-sidebar';
import { ChatTranscript } from './chat-transcript';
import type { IdentityMode } from './contracts';
import styles from './chat-welcome.module.css';
import { Button } from '../../components/ui/button';
import { useLiveAnswer } from './use-live-answer';
import {
  appendDemoConversationTurn,
  createDemoConversation,
  ensureDemoAccountSession,
  exportDemoAccountHistory,
  removeDemoConversation,
  renameDemoConversation,
  signOutDemoAccount,
  submitDemoFeedback,
} from './demo-account-runtime';
import type { FormalSessionSnapshot } from './formal-session-runtime';
import { buildPageMemoryHistoryTurn } from './history-turn';
import {
  consumeDemoQuota,
  getDemoQuotaStatus,
  type DemoQuotaStatus,
} from './demo-quota-runtime';
import { signOutAuthSession } from './auth-client';
import {
  deleteAccountHistoryConversation,
  readAccountHistory,
  renameAccountHistoryConversation,
  selectAccountHistoryAnswerVersion,
} from './account-history-client';
import type { ConversationRecord } from '@wild-force/contracts/history';
import { canApplyDemoHistoryResult } from './history-view-policy';
import {
  mergeAccountHistoryConversation,
  saveAccountHistoryTurn,
  shouldAppendInitialAccountTurn,
  type AccountHistorySaveIntent,
} from './account-history-write';
import { submitAccountFeedback } from './account-feedback-client';

type HistoryView =
  | { identity: 'guest'; status: 'guest' }
  | { identity: 'account'; status: 'loading' }
  | {
      identity: 'account';
      status: 'demo';
      conversations: readonly ConversationRecord[];
    }
  | {
      identity: 'account';
      status: 'remote-writable';
      conversations: readonly ConversationRecord[];
    }
  | { identity: 'account'; status: 'error'; message: string };

function demoHistoryView(snapshot: FormalSessionSnapshot): HistoryView {
  return snapshot.status === 'account'
    ? {
        identity: 'account',
        status: 'demo',
        conversations: snapshot.conversations,
      }
    : { identity: 'guest', status: 'guest' };
}

export function ChatWelcome({
  identity,
  failFirstRequest,
}: {
  identity: IdentityMode;
  failFirstRequest: boolean;
}) {
  void failFirstRequest;
  const router = useRouter();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const mobileToggleRef = useRef<HTMLButtonElement>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [input, setInput] = useState('');
  const [models, setModels] = useState<readonly { id: string; label: string; provider: string; model: string }[]>([]);
  const [modelId, setModelId] = useState('');
  // Keep the server render deterministic. The real module-memory quota window
  // is read after hydration so Date.now() cannot produce a React hydration
  // mismatch between the server and browser clocks.
  const [quotaStatus, setQuotaStatus] = useState<DemoQuotaStatus>(() => ({
    identity,
    limit: identity === 'account' ? 50 : 10,
    used: 0,
    remaining: identity === 'account' ? 50 : 10,
    resetAt: '2099-01-01T00:00:00.000Z',
  }));
  const [quotaBlockMessage, setQuotaBlockMessage] = useState('');
  const [signingOut, setSigningOut] = useState(false);
  const [authStatus, setAuthStatus] = useState('');
  const quotaRequestCounterRef = useRef(0);
  const [exportState, setExportState] = useState<
    'idle' | 'exporting' | 'success' | 'error'
  >('idle');
  const [storedHistoryView, setHistoryView] = useState<HistoryView>(
    identity === 'account'
      ? { identity: 'account', status: 'loading' }
      : { identity: 'guest', status: 'guest' },
  );
  const historyView = useMemo<HistoryView>(
    () =>
      storedHistoryView.identity === identity
        ? storedHistoryView
        : identity === 'account'
          ? { identity: 'account', status: 'loading' }
          : { identity: 'guest', status: 'guest' },
    [identity, storedHistoryView],
  );
  const [historyReloadKey, setHistoryReloadKey] = useState(0);
  const activeConversationIdRef = useRef<string | null>(null);
  const persistedAnswerIdsRef = useRef<Set<string>>(new Set());
  const pendingCloudSaveRef = useRef<AccountHistorySaveIntent | null>(null);
  const cloudWriteControllerRef = useRef<AbortController | null>(null);
  const [cloudSaveState, setCloudSaveState] = useState<
    'idle' | 'saving' | 'saved' | 'error'
  >('idle');
  const historyGenerationRef = useRef(0);
  const identityRef = useRef(identity);
  const historyViewRef = useRef(historyView);
  const answer = useLiveAnswer();

  useEffect(() => {
    const controller = new AbortController();
    void fetch('/api/models', { signal: controller.signal })
      .then((response) => response.ok ? response.json() : { models: [] })
      .then((payload: { models?: { id: string; label: string; provider: string; model: string }[] }) => {
        if (!payload.models?.length) return;
        setModels(payload.models);
        setModelId((current) => current || payload.models?.[0]?.id || '');
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  const selectAnswerVersion = useCallback(async (answerId: string) => {
    const logicalTurnId = answer.versions[0]?.answerId;
    const conversationId = activeConversationIdRef.current ?? answer.conversationId;
    answer.selectVersion(answerId);
    if (historyViewRef.current.status !== 'remote-writable' || !logicalTurnId || !conversationId) return;
    const result = await selectAccountHistoryAnswerVersion({
      conversationId,
      turnId: logicalTurnId,
      answerVersionId: answerId,
    });
    if (result.status === 'auth-required') {
      router.replace('/login');
      return;
    }
    if (result.status === 'success' && 'conversation' in result) {
      setHistoryView((current) => current.status === 'remote-writable'
        ? { ...current, conversations: mergeAccountHistoryConversation(current.conversations, result.conversation) }
        : current);
    }
  }, [answer, router]);

  const saveCloudIntent = useCallback(
    async (intent: AccountHistorySaveIntent) => {
      const historyGeneration = historyGenerationRef.current;
      cloudWriteControllerRef.current?.abort();
      const controller = new AbortController();
      cloudWriteControllerRef.current = controller;
      pendingCloudSaveRef.current = intent;
      setCloudSaveState('saving');
      const result = await saveAccountHistoryTurn({
        ...intent,
        signal: controller.signal,
      });
      if (cloudWriteControllerRef.current === controller) {
        cloudWriteControllerRef.current = null;
      }
      if (
        controller.signal.aborted ||
        historyGenerationRef.current !== historyGeneration ||
        identityRef.current !== 'account' ||
        historyViewRef.current.status !== 'remote-writable'
      ) {
        return;
      }
      if (result.status === 'auth-required') {
        pendingCloudSaveRef.current = null;
        setCloudSaveState('idle');
        router.replace('/login');
        return;
      }
      if (result.status !== 'success' || !('conversation' in result)) {
        setCloudSaveState('error');
        return;
      }
      pendingCloudSaveRef.current = null;
      activeConversationIdRef.current = result.conversation.conversationId;
      setHistoryView((current) =>
        current.identity === 'account' && current.status === 'remote-writable'
          ? {
              ...current,
              conversations: mergeAccountHistoryConversation(
                current.conversations,
                result.conversation,
              ),
            }
          : current,
      );
      setCloudSaveState('saved');
    },
    [router],
  );

  const canApplyDemoResult = useCallback(
    (generation: number): boolean =>
      canApplyDemoHistoryResult({
        operationGeneration: generation,
        currentGeneration: historyGenerationRef.current,
        identity: identityRef.current,
        historyStatus: historyViewRef.current.status,
      }),
    [],
  );

  useEffect(() => {
    identityRef.current = identity;
    historyViewRef.current = historyView;
  }, [historyView, identity]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuotaStatus(getDemoQuotaStatus({ identity }));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [identity]);

  const visibleExportState = historyView.status === 'demo' ? exportState : 'idle';
  const visibleQuotaStatus =
    quotaStatus.identity === identity
      ? quotaStatus
      : getDemoQuotaStatus({ identity });
  const quotaResetLabel = new Intl.DateTimeFormat('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(visibleQuotaStatus.resetAt));
  const exportAnnouncement =
    visibleExportState === 'success'
      ? '历史导出已开始下载'
      : visibleExportState === 'error'
        ? '导出失败，请稍后重试'
        : '';

  const handleExportHistory = useCallback(async () => {
    if (exportState === 'exporting' || historyView.status !== 'demo') return;
    setExportState('exporting');
    try {
      const artifact = await exportDemoAccountHistory();
      const buffer = new ArrayBuffer(artifact.bytes.byteLength);
      new Uint8Array(buffer).set(artifact.bytes);
      const blob = new Blob([buffer], { type: artifact.mimeType });
      const url = URL.createObjectURL(blob);
      try {
        const link = document.createElement('a');
        link.href = url;
        link.download = artifact.filename;
        link.click();
      } finally {
        window.setTimeout(() => URL.revokeObjectURL(url), 0);
      }
      setExportState('success');
    } catch {
      setExportState('error');
    }
  }, [exportState, historyView.status]);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const generation = historyGenerationRef.current + 1;
    historyGenerationRef.current = generation;
    cloudWriteControllerRef.current?.abort();
    cloudWriteControllerRef.current = null;
    pendingCloudSaveRef.current = null;
    if (identity !== 'account') {
      signOutDemoAccount();
      activeConversationIdRef.current = null;
      return () => {
        active = false;
        controller.abort();
        if (historyGenerationRef.current === generation) {
          historyGenerationRef.current += 1;
        }
      };
    }
    void readAccountHistory({ signal: controller.signal }).then(async (result) => {
      if (
        !active ||
        historyGenerationRef.current !== generation ||
        result.status === 'aborted'
      ) {
        return;
      }

      if (result.status === 'remote-writable') {
        signOutDemoAccount();
        activeConversationIdRef.current = null;
        setCloudSaveState('idle');
        setHistoryView({
          identity: 'account',
          status: 'remote-writable',
          conversations: result.conversations,
        });
        return;
      }

      if (result.status === 'demo-fallback') {
        try {
          const snapshot = await ensureDemoAccountSession();
          if (!active || historyGenerationRef.current !== generation) return;
          setHistoryView(demoHistoryView(snapshot));
          activeConversationIdRef.current =
            snapshot.status === 'account'
              ? snapshot.conversations[0]?.conversationId ?? null
              : null;
        } catch {
          if (!active || historyGenerationRef.current !== generation) return;
          activeConversationIdRef.current = null;
          setHistoryView({
            identity: 'account',
            status: 'error',
            message: '账号历史暂时无法读取，请稍后重试。',
          });
        }
        return;
      }

      signOutDemoAccount();
      activeConversationIdRef.current = null;
      if (result.status === 'auth-required') {
        setHistoryView({ identity: 'account', status: 'loading' });
        router.replace('/login');
        return;
      }
      setHistoryView({
        identity: 'account',
        status: 'error',
        message: result.message,
      });
    });
    return () => {
      active = false;
      controller.abort();
      if (historyGenerationRef.current === generation) {
        historyGenerationRef.current += 1;
      }
    };
  }, [historyReloadKey, identity, router]);

  useEffect(() => () => cloudWriteControllerRef.current?.abort(), []);

  useEffect(() => {
    const state = answer.state;
    if (
      identity !== 'account' ||
      historyView.status !== 'demo' ||
      state.status !== 'complete' ||
      !state.answerId ||
      !state.outcome ||
      !activeConversationIdRef.current ||
      persistedAnswerIdsRef.current.has(state.answerId)
    ) {
      return;
    }

    if (!shouldAppendInitialAccountTurn(answer.versions.length)) {
      persistedAnswerIdsRef.current.add(state.answerId);
      return;
    }

    const answerId = state.answerId;
    const historyGeneration = historyGenerationRef.current;
    persistedAnswerIdsRef.current.add(answerId);
    const turn = buildPageMemoryHistoryTurn({
      turnId: answerId,
      question: state.question,
      answer: state.text,
      citations: state.citations,
      outcome: state.outcome,
      ...(state.metadata ? { metadata: state.metadata } : {}),
      createdAt: new Date().toISOString(),
    });
    void appendDemoConversationTurn({
      conversationId: activeConversationIdRef.current,
      turn,
      updatedAt: turn.createdAt,
    })
      .then((snapshot) => {
        if (canApplyDemoResult(historyGeneration)) {
          setHistoryView(demoHistoryView(snapshot));
        }
      })
      .catch(() => {
        persistedAnswerIdsRef.current.delete(answerId);
      });
  }, [answer.state, answer.versions.length, canApplyDemoResult, historyView.status, identity]);

  useEffect(() => {
    const state = answer.state;
    if (
      identity !== 'account' ||
      historyView.status !== 'remote-writable' ||
      state.status !== 'complete' ||
      !state.answerId ||
      !state.outcome ||
      !answer.conversationId ||
      persistedAnswerIdsRef.current.has(state.answerId)
    ) {
      return;
    }

    // Persistent regeneration is finalized atomically by /api/chat after its
    // reserved slot succeeds. Do not mirror that answer through the initial
    // turn endpoint, or one logical question would be written twice.
    if (answer.versions.length > 1) {
      persistedAnswerIdsRef.current.add(state.answerId);
      return;
    }

    persistedAnswerIdsRef.current.add(state.answerId);
    const intent: AccountHistorySaveIntent = {
      conversationId: answer.conversationId,
      title: state.question.trim().slice(0, 200),
      createBeforeAppend: activeConversationIdRef.current === null,
      turn: {
        turnId: state.answerId,
        question: state.question,
        answerVersion: {
          answerVersionId: state.answerId,
          answer: state.text,
          citations: state.citations,
          outcome: state.outcome,
          ...(state.metadata ? { metadata: state.metadata } : {}),
        },
      },
    };
    void saveCloudIntent(intent);
  }, [
    answer.conversationId,
    answer.state,
    answer.versions.length,
    historyView.status,
    identity,
    saveCloudIntent,
  ]);

  const closeMobile = useCallback(() => {
    setMobileOpen(false);
    window.setTimeout(() => mobileToggleRef.current?.focus(), 0);
  }, []);

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    setAuthStatus('正在退出认证…');
    const result = await signOutAuthSession();
    if (!result.ok && result.code !== 'unavailable') {
      setSigningOut(false);
      setAuthStatus(result.message);
      return;
    }

    signOutDemoAccount();
    cloudWriteControllerRef.current?.abort();
    historyGenerationRef.current += 1;
    setHistoryView({ identity: 'guest', status: 'guest' });
    answer.reset();
    router.push('/login');
  }

  function resetConversation() {
    answer.reset();
    setInput('');
    persistedAnswerIdsRef.current = new Set();
    pendingCloudSaveRef.current = null;
    cloudWriteControllerRef.current?.abort();
    cloudWriteControllerRef.current = null;
    setCloudSaveState('idle');
    if (identity === 'account' && historyView.status === 'demo') {
      const conversationId = `conversation-${Date.now()}`;
      const historyGeneration = historyGenerationRef.current;
      activeConversationIdRef.current = conversationId;
      void createDemoConversation({
        conversationId,
        title: '新对话',
        createdAt: new Date().toISOString(),
      })
        .then((snapshot) => {
          if (canApplyDemoResult(historyGeneration)) {
            setHistoryView(demoHistoryView(snapshot));
          }
        })
        .catch(() => undefined);
    } else {
      activeConversationIdRef.current = null;
    }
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
        {identity !== 'account'
          ? '游客对话仅保存在当前页面 · 已审核知识优先'
          : historyView.status === 'remote-writable'
            ? '账号云端历史已连接 · 已审核知识优先'
            : historyView.status === 'demo'
              ? '账号历史为本地演示内存 · 已审核知识优先'
              : historyView.status === 'error'
                ? '账号历史读取失败 · 当前对话仅保存在页面'
                : '正在核验账号历史 · 已审核知识优先'}
      </p>

      <div className={styles.body}>
        <ChatSidebar
          identity={identity}
          collapsed={collapsed}
          mobileOpen={mobileOpen}
          onCollapse={() => setCollapsed((value) => !value)}
          onCloseMobile={closeMobile}
          onNewChat={resetConversation}
          conversations={
            historyView.status === 'demo' || historyView.status === 'remote-writable'
              ? historyView.conversations
              : []
          }
          historyMode={historyView.status}
          historyMessage={historyView.status === 'error' ? historyView.message : ''}
          onRetryHistory={() => {
            setHistoryView({ identity: 'account', status: 'loading' });
            setExportState('idle');
            setAuthStatus('');
            setHistoryReloadKey((value) => value + 1);
          }}
          exportingHistory={visibleExportState === 'exporting'}
          exportAnnouncement={exportAnnouncement}
          onExportHistory={() => {
            void handleExportHistory();
          }}
          onRenameConversation={(conversationId, title) => {
            if (historyView.status === 'remote-writable') {
              const historyGeneration = historyGenerationRef.current;
              void renameAccountHistoryConversation({ conversationId, title }).then((result) => {
                if (
                  historyGenerationRef.current !== historyGeneration ||
                  historyViewRef.current.status !== 'remote-writable'
                ) return;
                if (result.status === 'auth-required') {
                  router.replace('/login');
                } else if (result.status === 'success' && 'conversation' in result) {
                  setHistoryView((current) =>
                    current.identity === 'account' && current.status === 'remote-writable'
                      ? {
                          ...current,
                          conversations: mergeAccountHistoryConversation(
                            current.conversations,
                            result.conversation,
                          ),
                        }
                      : current,
                  );
                  setCloudSaveState('saved');
                } else {
                  setCloudSaveState('error');
                }
              });
              return;
            }
            if (historyView.status !== 'demo') return;
            const historyGeneration = historyGenerationRef.current;
            void renameDemoConversation({
              conversationId,
              title,
              updatedAt: new Date().toISOString(),
            })
              .then((snapshot) => {
                if (canApplyDemoResult(historyGeneration)) {
                  setHistoryView(demoHistoryView(snapshot));
                }
              })
              .catch(() => undefined);
          }}
          onDeleteConversation={(conversationId) => {
            if (historyView.status === 'remote-writable') {
              const historyGeneration = historyGenerationRef.current;
              void deleteAccountHistoryConversation({ conversationId }).then((result) => {
                if (
                  historyGenerationRef.current !== historyGeneration ||
                  historyViewRef.current.status !== 'remote-writable'
                ) return;
                if (result.status === 'auth-required') {
                  router.replace('/login');
                } else if (result.status === 'success') {
                  setHistoryView((current) =>
                    current.identity === 'account' && current.status === 'remote-writable'
                      ? {
                          ...current,
                          conversations: current.conversations.filter(
                            (item) => item.conversationId !== conversationId,
                          ),
                        }
                      : current,
                  );
                  if (activeConversationIdRef.current === conversationId) {
                    activeConversationIdRef.current = null;
                    answer.reset();
                  }
                  setCloudSaveState('saved');
                } else {
                  setCloudSaveState('error');
                }
              });
              return;
            }
            if (historyView.status !== 'demo') return;
            const historyGeneration = historyGenerationRef.current;
            void removeDemoConversation({
              conversationId,
              deletedAt: new Date().toISOString(),
            })
              .then((snapshot) => {
                if (!canApplyDemoResult(historyGeneration)) return;
                setHistoryView(demoHistoryView(snapshot));
                if (activeConversationIdRef.current === conversationId) {
                  activeConversationIdRef.current =
                    snapshot.status === 'account'
                      ? snapshot.conversations[0]?.conversationId ?? null
                      : null;
                  answer.reset();
                  setExportState('idle');
                }
              })
              .catch(() => undefined);
          }}
        />

        <section
          id="chat-main"
          className={styles.workspace}
          tabIndex={-1}
        >
          <header className={styles.topbar}>
            <Button
              ref={mobileToggleRef}
              className={styles.mobileToggle}
              variant="outline"
              type="button"
              aria-controls="chat-sidebar"
              aria-expanded={mobileOpen}
              onClick={() => {
                // Let the triggering click finish before Radix mounts the
                // modal sheet. This prevents Playwright/touch activation from
                // racing a parent render and detaching the trigger node.
                window.setTimeout(() => {
                  setCollapsed(false);
                  setMobileOpen(true);
                }, 0);
              }}
            >
              会话
            </Button>
            <div>
              <b>KNOWLEDGE MODE</b>
              <small>已审核知识优先 · 模型补充明确标注</small>
            </div>
            <span className={styles.quotaNote} data-quota-status>
              本地演示限额 · 剩余 {visibleQuotaStatus.remaining} 次 · {quotaResetLabel} 恢复
            </span>
            {identity === 'account' ? (
              <Button variant="ghost" type="button" onClick={() => void handleSignOut()} disabled={signingOut}>
                {historyView.status === 'remote-writable' ? '退出登录' : '退出登录演示'}
              </Button>
            ) : (
              <span>游客对话不会保存</span>
            )}
            {authStatus ? (
              <span role="status" aria-live="polite">
                {authStatus}
              </span>
            ) : null}
            {identity === 'account' && historyView.status === 'remote-writable' ? (
              cloudSaveState === 'error' ? (
                <span role="status" aria-live="polite">
                  云端保存失败
                  <Button
                    variant="ghost"
                    type="button"
                    onClick={() => {
                      const intent = pendingCloudSaveRef.current;
                      if (intent) void saveCloudIntent(intent);
                    }}
                  >
                    重试保存
                  </Button>
                </span>
              ) : cloudSaveState === 'saving' ? (
                <span role="status" aria-live="polite">正在保存到云端…</span>
              ) : cloudSaveState === 'saved' ? (
                <span role="status" aria-live="polite">已保存到云端</span>
              ) : null
            ) : null}
          </header>

          <ChatTranscript
            state={answer.state}
            turns={answer.turns}
            versions={answer.versions}
            selectedVersionIndex={answer.selectedVersionIndex}
            isRegenerating={answer.isRegenerating}
            onSelectVersion={(answerId) => void selectAnswerVersion(answerId)}
            onRegenerate={() => answer.regenerate(historyView.status === 'remote-writable')}
            onSelectPrompt={(question) => {
              setInput(question);
              inputRef.current?.focus();
            }}
            onRetry={answer.retry}
            feedbackMode={
              identity === 'account' && historyView.status === 'remote-writable'
                ? 'persistent'
                : identity === 'account' && historyView.status === 'demo'
                  ? 'demo'
                  : 'page'
            }
            onSubmitFeedback={
              identity === 'account' && historyView.status === 'remote-writable'
                ? async (submission) => {
                    const result = await submitAccountFeedback(submission);
                    if (result.status === 'success') return;
                    if (result.status === 'auth-required') {
                      router.replace('/login');
                    }
                    throw new Error(result.message);
                  }
                : identity === 'account' && historyView.status === 'demo'
                ? async (submission) => {
                    await submitDemoFeedback(submission);
                  }
                : undefined
            }
          />

          <ChatComposer
            ref={inputRef}
            value={input}
            generating={answer.state.status === 'generating'}
            onChange={setInput}
            onSubmit={(question) => {
              setInput('');
              quotaRequestCounterRef.current += 1;
              const quota = consumeDemoQuota({
                identity,
                idempotencyKey: `demo-quota-${identity}-${quotaRequestCounterRef.current}`,
              });
              setQuotaStatus(quota.status);
              if (quota.decision.status === 'blocked') {
                const resetLabel = new Intl.DateTimeFormat('zh-CN', {
                  hour: '2-digit',
                  minute: '2-digit',
                }).format(new Date(quota.decision.resetAt));
                setQuotaBlockMessage(
                  `本地演示限额已用尽，将于 ${resetLabel} 恢复。`,
                );
                return;
              }
              setQuotaBlockMessage('');
              answer.start(question, modelId || undefined);
            }}
            onStop={answer.stop}
            announcement={quotaBlockMessage || answer.announcement}
            models={models}
            modelId={modelId}
            onModelChange={setModelId}
            onAddCustomModel={() => router.push(`/settings/models?identity=${identity}`)}
          />
        </section>
      </div>
    </main>
  );
}
