'use client';

import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import type { LiveChatHistoryTurn, LiveChatRequest } from '@wild-force/contracts/live-chat';
import { INITIAL_LIVE_ANSWER_STATE, liveAnswerReducer } from './live-answer-reducer';
import type { LiveAnswerState } from './live-answer-reducer';
import { LiveStreamProtocolError, parseLiveChatResponse } from './live-ndjson-parser';
import {
  EMPTY_PAGE_ANSWER_VERSIONS,
  appendPageAnswerVersion,
  asCompleteLiveAnswer,
  selectPageAnswerVersion,
  selectedPageAnswerVersion,
} from './answer-version-state';
import type { PageAnswerVersions } from './answer-version-state';

function historyFrom(states: LiveAnswerState[]): LiveChatHistoryTurn[] {
  return states
    .filter((turn): turn is Exclude<LiveAnswerState, { status: 'idle' }> => turn.status === 'complete')
    .filter((turn) => turn.text.trim().length > 0)
    .slice(-6)
    .map((turn) => ({ question: turn.question, answer: turn.text.slice(0, 12000) }));
}

export function useLiveAnswer(): {
  state: LiveAnswerState;
  turns: LiveAnswerState[];
  conversationId: string | null;
  announcement: string;
  start: (question: string, modelId?: string) => void;
  stop: () => void;
  retry: () => void;
  regenerate: (persistent?: boolean) => void;
  selectVersion: (answerId: string) => void;
  versions: readonly import('./answer-version-state').CompleteLiveAnswer[];
  selectedVersionIndex: number;
  isRegenerating: boolean;
  reset: () => void;
} {
  const [state, dispatchBase] = useReducer(liveAnswerReducer, INITIAL_LIVE_ANSWER_STATE);
  const [turns, setTurns] = useState<LiveAnswerState[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [versionState, setVersionState] = useState<PageAnswerVersions>(EMPTY_PAGE_ANSWER_VERSIONS);
  const versionStateRef = useRef<PageAnswerVersions>(EMPTY_PAGE_ANSWER_VERSIONS);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const stateRef = useRef<LiveAnswerState>(INITIAL_LIVE_ANSWER_STATE);
  const turnsRef = useRef<LiveAnswerState[]>([]);
  const controllerRef = useRef<AbortController | null>(null);
  const generationRef = useRef(0);
  const questionRef = useRef('');
  const requestIdRef = useRef('');
  const requestHistoryRef = useRef<LiveChatHistoryTurn[]>([]);
  const conversationIdRef = useRef<string | null>(null);

  const dispatch = useCallback((action: Parameters<typeof liveAnswerReducer>[1]) => {
    stateRef.current = liveAnswerReducer(stateRef.current, action);
    dispatchBase(action);
  }, []);

  const run = useCallback((question: string, options: { retry?: boolean; regenerate?: boolean; persistent?: boolean; modelId?: string } = {}) => {
    controllerRef.current?.abort();
    const generation = ++generationRef.current;
    const controller = new AbortController();
    controllerRef.current = controller;
    questionRef.current = question;
    const retry = options.retry === true;
    const regenerate = options.regenerate === true;
    const currentState = stateRef.current;
    const selected = selectedPageAnswerVersion(versionStateRef.current);
    const nextTurns = !retry && !regenerate && (selected ?? currentState).status !== 'idle'
      ? [...turnsRef.current, selected ?? currentState]
      : turnsRef.current;
    if (!retry && !regenerate && (selected ?? currentState).status !== 'idle') {
      turnsRef.current = nextTurns;
      setTurns(nextTurns);
    }
    const history = retry || regenerate
      ? requestHistoryRef.current
      : historyFrom(nextTurns);
    if (!retry && !regenerate) {
      requestHistoryRef.current = history;
      versionStateRef.current = EMPTY_PAGE_ANSWER_VERSIONS;
      setVersionState(EMPTY_PAGE_ANSWER_VERSIONS);
    }
    if (!retry) {
      requestIdRef.current = `req-${Date.now()}-${generation}`;
    }
    setIsRegenerating(regenerate);
    dispatch({ type: 'begin', generation, question });
    void (async () => {
      try {
        if (conversationIdRef.current === null) {
          conversationIdRef.current = `conversation-${Date.now()}`;
          setConversationId(conversationIdRef.current);
        }
        const payload: LiveChatRequest = {
          question,
          conversationId: conversationIdRef.current,
          clientRequestId: requestIdRef.current,
          history,
          ...(options.modelId ? { modelId: options.modelId } : {}),
          ...(regenerate && options.persistent && selected?.answerId ? {
            regeneration: {
              conversationId: conversationIdRef.current,
              turnId: versionStateRef.current.versions[0]?.answerId ?? selected.answerId,
            },
          } : {}),
        };
        const response = await fetch('/api/chat', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload), signal: controller.signal,
        });
        if (!response.ok) {
          dispatch({ type: 'fail', generation, message: response.status === 503 ? '回答服务暂时不可用，请稍后重试。' : '请求格式无效，请重试。' });
          return;
        }
        await parseLiveChatResponse(response, (event) => dispatch({ type: 'event', generation, event }));
        const completed = asCompleteLiveAnswer(stateRef.current);
        if (completed) {
          versionStateRef.current = appendPageAnswerVersion(versionStateRef.current, completed);
          setVersionState(versionStateRef.current);
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        dispatch({ type: 'fail', generation, message: error instanceof LiveStreamProtocolError ? '回答数据无效，请重试。' : '回答服务中断，请重试。' });
      } finally {
        if (controllerRef.current === controller) {
          controllerRef.current = null;
          setIsRegenerating(false);
        }
      }
    })();
  }, [dispatch]);

  const start = useCallback((question: string, modelId?: string) => run(question, modelId ? { modelId } : {}), [run]);
  const stop = useCallback(() => {
    const generation = generationRef.current;
    controllerRef.current?.abort();
    controllerRef.current = null;
    dispatch({ type: 'stop', generation });
  }, [dispatch]);
  const retry = useCallback(() => {
    if (questionRef.current && (stateRef.current.status === 'failed' || stateRef.current.status === 'stopped')) {
      run(questionRef.current, { retry: true });
    }
  }, [run]);
  const regenerate = useCallback((persistent = false) => {
    const selected = selectedPageAnswerVersion(versionStateRef.current);
    if (selected && versionStateRef.current.versions.length < 10 && !controllerRef.current) {
      run(selected.question, { regenerate: true, persistent });
    }
  }, [run]);
  const selectVersion = useCallback((answerId: string) => {
    if (controllerRef.current) return;
    versionStateRef.current = selectPageAnswerVersion(versionStateRef.current, answerId);
    setVersionState(versionStateRef.current);
  }, []);
  const reset = useCallback(() => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    generationRef.current += 1;
    questionRef.current = '';
    requestIdRef.current = '';
    requestHistoryRef.current = [];
    conversationIdRef.current = `conversation-${Date.now()}-${generationRef.current}`;
    setConversationId(conversationIdRef.current);
    turnsRef.current = [];
    setTurns([]);
    versionStateRef.current = EMPTY_PAGE_ANSWER_VERSIONS;
    setVersionState(EMPTY_PAGE_ANSWER_VERSIONS);
    dispatch({ type: 'reset' });
  }, [dispatch]);
  useEffect(() => () => { controllerRef.current?.abort(); }, []);
  const announcement = state.status === 'generating' ? '正在检索并组织回答' : state.status === 'complete' ? '回答已完成' : state.status === 'stopped' ? '已停止生成，保留已显示内容' : state.status === 'failed' ? state.message ?? '回答失败' : '';
  const selectedVersion = selectedPageAnswerVersion(versionState);
  const displayState = selectedVersion ?? state;
  return {
    state: displayState,
    turns,
    conversationId,
    announcement,
    start,
    stop,
    retry,
    regenerate,
    selectVersion,
    versions: versionState.versions,
    selectedVersionIndex: selectedVersion
      ? versionState.versions.findIndex((version) => version.answerId === selectedVersion.answerId)
      : -1,
    isRegenerating,
    reset,
  };
}
