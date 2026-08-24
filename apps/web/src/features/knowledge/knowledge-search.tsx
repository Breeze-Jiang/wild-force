'use client';

import { useEffect, useRef, useState } from 'react';
import {
  knowledgeSearchErrorSchema,
  knowledgeSearchResponseSchema,
} from '@wild-force/contracts/knowledge';
import type {
  KnowledgeSearchRequest,
  KnowledgeSearchResponse,
} from '@wild-force/contracts/knowledge';
import { KnowledgeResult } from './knowledge-result';
import styles from './knowledge.module.css';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../components/ui/select';
import { Skeleton } from '../../components/ui/skeleton';

type SearchState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'result'; result: KnowledgeSearchResponse }
  | { status: 'error'; title: string; message: string };

function liveStatus(state: SearchState) {
  if (state.status === 'loading') return '正在检索已审核知识。';
  if (state.status !== 'result') return '';
  if (state.result.outcome === 'matched') {
    return `已找到 ${state.result.results.length} 条已审核结论。`;
  }
  return state.result.outcome === 'insufficient-evidence'
    ? '当前证据不足。'
    : '这个问题属于医疗安全边界。';
}

const topicOptions: Array<{
  value: NonNullable<KnowledgeSearchRequest['topic']>;
  label: string;
}> = [
  { value: 'training-frequency', label: '训练频率' },
  { value: 'training-volume', label: '训练量' },
  { value: 'training-intensity', label: '训练强度' },
  { value: 'progressive-overload', label: '渐进增加负荷' },
  { value: 'exercise-learning', label: '动作学习' },
  { value: 'rest-intervals', label: '组间休息' },
  { value: 'warm-up', label: '热身' },
  { value: 'recovery', label: '恢复' },
  { value: 'sleep', label: '睡眠' },
  { value: 'fat-loss', label: '减脂' },
  { value: 'muscle-gain', label: '增肌' },
  { value: 'protein', label: '蛋白质' },
  { value: 'supplements', label: '常见补剂' },
];

const movementOptions: Array<{
  value: NonNullable<KnowledgeSearchRequest['movement']>;
  label: string;
}> = [
  { value: 'squat', label: '深蹲' },
  { value: 'hinge-deadlift', label: '髋铰链 / 硬拉' },
  { value: 'bench-press', label: '卧推' },
  { value: 'row', label: '划船' },
  { value: 'vertical-pull', label: '垂直拉' },
  { value: 'overhead-press', label: '过顶推举' },
  { value: 'split-squat-lunge', label: '分腿蹲 / 弓步' },
];

const suggestedQueries = [
  '新手一周练几次力量训练',
  '力量训练后一定要喝蛋白粉吗',
  '深蹲的动作学习重点是什么',
] as const;

function errorCopy(error: unknown) {
  const parsed = knowledgeSearchErrorSchema.safeParse(error);
  if (!parsed.success) {
    return {
      title: '检索失败',
      message: '没有收到可验证的知识结果，请重新尝试。',
    };
  }
  if (parsed.data.error === 'KNOWLEDGE_NOT_PUBLISHED') {
    return {
      title: '知识库尚未发布',
      message: '当前没有可供用户检索的正式活动快照。',
    };
  }
  if (parsed.data.error === 'KNOWLEDGE_SNAPSHOT_INVALID') {
    return {
      title: '知识库暂时不可用',
      message: '活动快照未通过完整性检查，请稍后重试。',
    };
  }
  return { title: '请求格式无效', message: parsed.data.message };
}

export function KnowledgeSearch() {
  const [query, setQuery] = useState('');
  const [topic, setTopic] = useState('');
  const [movement, setMovement] = useState('');
  const [inputError, setInputError] = useState('');
  const [state, setState] = useState<SearchState>({ status: 'idle' });
  const inputRef = useRef<HTMLInputElement>(null);
  const requestRef = useRef<{
    controller: AbortController;
    generation: number;
  } | null>(null);
  const generationRef = useRef(0);

  useEffect(
    () => () => {
      requestRef.current?.controller.abort();
    },
    [],
  );

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedQuery = query.trim();
    if (!trimmedQuery) {
      setInputError('请先输入一个健身问题');
      inputRef.current?.focus();
      return;
    }

    setInputError('');
    requestRef.current?.controller.abort();
    const controller = new AbortController();
    const generation = generationRef.current + 1;
    generationRef.current = generation;
    requestRef.current = { controller, generation };
    setState({ status: 'loading' });

    const body: KnowledgeSearchRequest = {
      query: trimmedQuery,
      population: 'healthy-adult-beginners',
      limit: 8,
      ...(topic
        ? { topic: topic as NonNullable<KnowledgeSearchRequest['topic']> }
        : {}),
      ...(movement
        ? {
            movement:
              movement as NonNullable<KnowledgeSearchRequest['movement']>,
          }
        : {}),
    };

    try {
      const response = await fetch('/api/knowledge/search', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        cache: 'no-store',
        signal: controller.signal,
      });
      const responseBody = (await response.json()) as unknown;
      if (requestRef.current?.generation !== generation) return;

      if (!response.ok) {
        setState({ status: 'error', ...errorCopy(responseBody) });
        return;
      }
      const result = knowledgeSearchResponseSchema.parse(responseBody);
      setState({ status: 'result', result });
    } catch {
      if (controller.signal.aborted) return;
      if (requestRef.current?.generation !== generation) return;
      setState({
        status: 'error',
        title: '检索请求失败',
        message: '无法连接知识检索服务，请检查网络后重新尝试。',
      });
    } finally {
      if (requestRef.current?.generation === generation) {
        requestRef.current = null;
      }
    }
  }

  return (
    <section id="knowledge-main" className={styles.searchWorkspace}>
      <div className={styles.intro}>
        <p className={styles.eyebrow}>ASK. VERIFY. MOVE.</p>
        <h1>检索已审核的健身知识</h1>
        <p className={styles.introCopy}>
          先看正式发布的权威资料，再看经过证据核验的博主观点和动作演示。候选、广告和未审核内容不会出现在结果里。
        </p>
        <div className={styles.calibration} aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
      </div>

      <form className={styles.searchForm} onSubmit={submit} noValidate>
        <label className={styles.queryField}>
          <span>健身问题</span>
          <Input
            ref={inputRef}
            name="query"
            type="search"
            value={query}
            maxLength={200}
            autoComplete="off"
            placeholder="例如：新手一周练几次力量训练…"
            aria-describedby={inputError ? 'knowledge-query-error' : undefined}
            aria-invalid={Boolean(inputError)}
            onChange={(event) => {
              setQuery(event.target.value);
              if (inputError) setInputError('');
            }}
          />
        </label>
        <Button className={styles.searchButton} variant="primary" type="submit" disabled={state.status === 'loading'}>
          {state.status === 'loading' ? '正在检索…' : '检索知识'}
        </Button>
        <div className={styles.filters}>
          <label>
            <span>主题</span>
            <Select value={topic} onValueChange={setTopic}>
              <SelectTrigger className={styles.filterSelect} aria-label="主题"><SelectValue placeholder="全部主题" /></SelectTrigger>
              <SelectContent>
              {topicOptions.map((option) => (
                <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
              ))}
              </SelectContent>
            </Select>
          </label>
          <label>
            <span>动作</span>
            <Select value={movement} onValueChange={setMovement}>
              <SelectTrigger className={styles.filterSelect} aria-label="动作"><SelectValue placeholder="全部动作" /></SelectTrigger>
              <SelectContent>
              {movementOptions.map((option) => (
                <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
              ))}
              </SelectContent>
            </Select>
          </label>
          <p>适用范围：健康成年新手</p>
        </div>
        <p
          id="knowledge-query-error"
          className={styles.formError}
          role={inputError ? 'alert' : undefined}
        >
          {inputError}
        </p>
        <div className={styles.suggestions} role="group" aria-label="示例问题">
          {suggestedQueries.map((suggestion) => (
            <Button
              key={suggestion}
              type="button"
              variant="ghost"
              onClick={() => {
                setQuery(suggestion);
                setInputError('');
                inputRef.current?.focus();
              }}
            >
              <span>{suggestion}</span>
              <span aria-hidden="true">↗</span>
            </Button>
          ))}
        </div>
      </form>

      <p className="sr-only" role="status" aria-atomic="true">
        {liveStatus(state)}
      </p>
      <div className={styles.resultRegion} aria-busy={state.status === 'loading'}>
        {state.status === 'loading' ? (
          <div className={styles.loadingState}>
            <Skeleton className={styles.loadingLine} />
            <p>正在核对活动快照与证据关系…</p>
          </div>
        ) : null}
        {state.status === 'error' ? (
          <section className={styles.errorState} role="alert">
            <p>SEARCH UNAVAILABLE</p>
            <h2>{state.title}</h2>
            <span>{state.message}</span>
          </section>
        ) : null}
        {state.status === 'result' ? (
          <KnowledgeResult response={state.result} />
        ) : null}
      </div>
    </section>
  );
}
