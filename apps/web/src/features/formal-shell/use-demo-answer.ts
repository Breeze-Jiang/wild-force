'use client';

import { useCallback, useEffect, useReducer, useRef } from 'react';
import type { DemoChatRequest } from '@wild-force/contracts/demo-chat';
import {
  INITIAL_DEMO_ANSWER_STATE,
  demoAnswerReducer,
} from './demo-answer-reducer';
import type { DemoAnswerState } from './demo-answer-reducer';
import {
  DemoStreamProtocolError,
  parseDemoChatResponse,
} from './demo-ndjson-parser';

export type UseDemoAnswerResult = {
  state: DemoAnswerState;
  announcement: string;
  start: (question: string) => void;
  stop: () => void;
  retry: () => void;
  reset: () => void;
};

function announcementFor(state: DemoAnswerState) {
  switch (state.status) {
    case 'idle':
      return '';
    case 'generating':
      return '正在核验演示资料';
    case 'stopped':
      return '已停止生成，保留已显示内容';
    case 'failed':
      return state.message;
    case 'complete':
      return '演示回答已完成';
  }
}

function safeRequestError(status: number) {
  return status === 422
    ? '当前本地演示仅支持指定问题。'
    : '演示请求无效，请重试。';
}

export function useDemoAnswer({
  failFirstRequest,
}: {
  failFirstRequest: boolean;
}): UseDemoAnswerResult {
  const [state, dispatch] = useReducer(
    demoAnswerReducer,
    INITIAL_DEMO_ANSWER_STATE,
  );
  const controllerRef = useRef<AbortController | null>(null);
  const generationRef = useRef(0);
  const currentQuestionRef = useRef('');
  const failureAvailableRef = useRef(failFirstRequest);

  const run = useCallback((question: string, scenario: DemoChatRequest['scenario']) => {
    controllerRef.current?.abort();
    const generation = ++generationRef.current;
    const controller = new AbortController();
    controllerRef.current = controller;
    currentQuestionRef.current = question;
    dispatch({ type: 'begin', generation, question });

    void (async () => {
      try {
        const response = await fetch('/api/chat/demo', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ question, scenario } satisfies DemoChatRequest),
          signal: controller.signal,
        });
        if (!response.ok) {
          dispatch({
            type: 'fail',
            generation,
            message: safeRequestError(response.status),
          });
          return;
        }
        await parseDemoChatResponse(response, (event) => {
          dispatch({ type: 'event', generation, event });
        });
      } catch (error) {
        if (controller.signal.aborted) return;
        dispatch({
          type: 'fail',
          generation,
          message:
            error instanceof DemoStreamProtocolError
              ? '演示回答数据无效，请重试。'
              : '演示回答中断，请重试。',
        });
      } finally {
        if (controllerRef.current === controller) controllerRef.current = null;
      }
    })();
  }, []);

  const start = useCallback(
    (question: string) => {
      const scenario = failureAvailableRef.current ? 'failure' : 'success';
      failureAvailableRef.current = false;
      run(question, scenario);
    },
    [run],
  );

  const stop = useCallback(() => {
    const generation = generationRef.current;
    controllerRef.current?.abort();
    controllerRef.current = null;
    dispatch({ type: 'stop', generation });
  }, []);

  const retry = useCallback(() => {
    const question = currentQuestionRef.current;
    if (question) run(question, 'success');
  }, [run]);

  const reset = useCallback(() => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    generationRef.current += 1;
    currentQuestionRef.current = '';
    failureAvailableRef.current = failFirstRequest;
    dispatch({ type: 'reset' });
  }, [failFirstRequest]);

  useEffect(
    () => () => {
      generationRef.current += 1;
      controllerRef.current?.abort();
      controllerRef.current = null;
    },
    [],
  );

  return {
    state,
    announcement: announcementFor(state),
    start,
    stop,
    retry,
    reset,
  };
}
