'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import type { FeedbackSubmission } from '@wild-force/contracts/feedback';
import type { LiveChatCitation } from '@wild-force/contracts/live-chat';
import type { LiveAnswerState } from './live-answer-reducer';
import styles from './chat-welcome.module.css';
import { ReferenceMedia } from './reference-media';
import { LiveAnswerActions } from './live-answer-actions';
import type { FeedbackPersistenceMode } from './live-answer-actions';
import { AnswerVersionControls } from './answer-version-controls';
import type { CompleteLiveAnswer } from './answer-version-state';
import { Button } from '../../components/ui/button';
import { Skeleton } from '../../components/ui/skeleton';
import { Badge } from '../../components/ui/badge';

const PROMPTS = [
  ['训练频率', '新手一周练几次力量训练合适？'],
  ['动作学习', '深蹲时膝盖到底能不能超过脚尖？'],
  ['基础饮食', '力量训练后一定要喝蛋白粉吗？'],
  ['恢复睡眠', '力量训练后怎样安排恢复和睡眠？'],
] as const;

type ChatTranscriptProps = {
  state: LiveAnswerState;
  turns: LiveAnswerState[];
  onSelectPrompt: (question: string) => void;
  onRetry: () => void;
  versions: readonly CompleteLiveAnswer[];
  selectedVersionIndex: number;
  isRegenerating: boolean;
  onSelectVersion: (answerId: string) => void;
  onRegenerate: () => void;
  feedbackMode: FeedbackPersistenceMode;
  onSubmitFeedback: ((submission: FeedbackSubmission) => Promise<void>) | undefined;
};

function SourceList({ sources, label }: { sources: LiveChatCitation[]; label: string }) {
  const [expanded, setExpanded] = useState(false);
  if (sources.length === 0) return null;
  const visibleSources = expanded ? sources : sources.slice(0, 1);
  return (
    <section className={styles.sources} aria-label={label}>
      <header className={styles.sourcesHeader}>
        <p className={styles.sourcesLabel}>已审核资料依据</p>
        {sources.length > 1 ? (
          <Button type="button" variant="ghost" onClick={() => setExpanded((value) => !value)}>
            {expanded ? '收起依据' : `查看全部 ${sources.length}`}
          </Button>
        ) : null}
      </header>
      <div className={styles.sourceList} data-expanded={expanded}>
      {visibleSources.map((source) => (
        <a key={source.sourceId} href={source.url} target="_blank" rel="noreferrer">
          <span>{source.institution}</span>
          <b>{source.title}</b>
          <small>{source.supportedClaim}</small>
        </a>
      ))}
      </div>
    </section>
  );
}

function TranscriptTurn({
  state,
  number,
  active,
  onRetry,
  feedbackMode,
  onSubmitFeedback,
  versions,
  selectedVersionIndex,
  isRegenerating,
  onSelectVersion,
  onRegenerate,
}: {
  state: Exclude<LiveAnswerState, { status: 'idle' }>;
  number: number;
  active: boolean;
  onRetry?: () => void;
  feedbackMode: FeedbackPersistenceMode;
  onSubmitFeedback: ((submission: FeedbackSubmission) => Promise<void>) | undefined;
  versions?: readonly CompleteLiveAnswer[];
  selectedVersionIndex?: number;
  isRegenerating?: boolean;
  onSelectVersion?: (answerId: string) => void;
  onRegenerate?: () => void;
}) {
  const sourceKinds = state.sourceKinds;
  return (
    <article className={styles.turn} data-chat-turn={number}>
      <header className={styles.question} data-user-question>
        <p>QUESTION / {String(number).padStart(2, '0')}</p>
        <h1>{state.question}</h1>
      </header>
      <section className={styles.answer} data-answer data-answer-status={state.status} aria-label="阿野回答">
        <header className={styles.answerHeader}>
          <p>AYE / LIVE ANSWER</p>
          <Badge kind={sourceKinds.has('safety-boundary') ? 'danger' : sourceKinds.has('reviewed-knowledge') ? 'energy' : 'supplement'}>{sourceKinds.has('reviewed-knowledge') ? '已审核资料依据' : sourceKinds.has('safety-boundary') ? '医疗安全边界' : state.outcome === 'insufficient-evidence' ? '证据不足 · 阿野补充' : '阿野知识补充'}</Badge>
        </header>
        {state.status === 'complete' && state.metadata ? (
          <p className={styles.answerMetadata} data-answer-metadata>
            资料 {state.metadata.knowledgeVersion} · 模型 {state.metadata.modelVersion}
          </p>
        ) : null}
        {state.status === 'generating' ? <span className={styles.progress} aria-hidden="true" /> : null}
        {state.status === 'generating' ? <div className={styles.answerSkeleton} aria-hidden="true"><Skeleton /><Skeleton /><Skeleton /></div> : null}
        {state.text ? <div className={styles.answerBlock}><p className={sourceKinds.has('safety-boundary') ? styles.boundaryText : styles.answerLead}>{state.text}</p></div> : null}
        {state.status === 'stopped' || state.status === 'failed' ? (
          <div className={styles.partialState}>
            <b>{state.status === 'stopped' ? '回答已停止' : '回答未完成'}</b>
            <p>{state.status === 'stopped' ? '已保留当前内容，可以从同一问题重新尝试。' : state.message ?? '这一轮没有完成。'}</p>
            {active && onRetry ? <Button type="button" variant="outline" onClick={onRetry}>重新尝试</Button> : null}
          </div>
        ) : null}
        {state.status === 'complete' ? <SourceList sources={state.citations} label={active ? '回答来源' : `第 ${number} 轮回答来源`} /> : null}
        {state.status === 'complete' ? <ReferenceMedia media={state.media} /> : null}
        {active && state.status === 'complete' && state.answerId && state.metadata ? (
          <>
          {versions && onSelectVersion && onRegenerate ? (
            <AnswerVersionControls
              current={(selectedVersionIndex ?? 0) + 1}
              total={versions.length}
              generating={isRegenerating === true}
              ready={versions.length > 0 && (selectedVersionIndex ?? -1) >= 0}
              onPrevious={() => {
                const previous = versions[(selectedVersionIndex ?? 0) - 1];
                if (previous) onSelectVersion(previous.answerId);
              }}
              onNext={() => {
                const next = versions[(selectedVersionIndex ?? 0) + 1];
                if (next) onSelectVersion(next.answerId);
              }}
              onRegenerate={onRegenerate}
            />
          ) : null}
          <LiveAnswerActions
            question={state.question}
            answerId={state.answerId}
            answer={state.text}
            citations={state.citations}
            metadata={state.metadata}
            feedbackMode={feedbackMode}
            onSubmitFeedback={onSubmitFeedback}
          />
          </>
        ) : null}
        {state.outcome === 'medical-safety-boundary' ? <p className={styles.boundary}>仅供参考，如有不适，请到正规医疗机构询问。</p> : null}
      </section>
    </article>
  );
}

export function ChatTranscript({
  state,
  turns,
  onSelectPrompt,
  onRetry,
  feedbackMode,
  onSubmitFeedback,
  versions,
  selectedVersionIndex,
  isRegenerating,
  onSelectVersion,
  onRegenerate,
}: ChatTranscriptProps) {
  const transcriptRef = useRef<HTMLDivElement>(null);
  const lastQuestionRef = useRef<string | null>(null);
  const shouldFollowRef = useRef(true);
  const activeQuestion = state.status === 'idle' ? null : state.question;
  const activeText = state.status === 'idle' ? '' : state.text;
  const activeAnswerId = state.status === 'idle' ? null : state.answerId;
  const activeCitationCount = state.status === 'idle' ? 0 : state.citations.length;
  const activeMediaCount = state.status === 'idle' ? 0 : state.media.length;

  useLayoutEffect(() => {
    if (activeQuestion === null) {
      lastQuestionRef.current = null;
      return;
    }

    const transcript = transcriptRef.current;
    if (!transcript) return;

    const questionChanged = lastQuestionRef.current !== activeQuestion;
    lastQuestionRef.current = activeQuestion;
    if (questionChanged || shouldFollowRef.current) {
      shouldFollowRef.current = true;
      transcript.scrollTop = transcript.scrollHeight;
    }
  }, [
    activeAnswerId,
    activeCitationCount,
    activeMediaCount,
    activeQuestion,
    activeText,
    state.status,
    turns.length,
  ]);

  if (state.status === 'idle' && turns.length === 0) {
    return (
      <div className={styles.welcome}>
        <p>ASK. VERIFY. MOVE.</p>
        <h1>今天想弄明白什么？</h1>
        <div className={styles.prompts} aria-label="推荐问题">
          {PROMPTS.map(([label, question]) => (
            <Button key={question} variant="ghost" type="button" onClick={() => onSelectPrompt(question)}>
              <span>{label}</span><b>{question}</b><i aria-hidden="true">↗</i>
            </Button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={transcriptRef}
      className={styles.transcript}
      data-chat-transcript
      onScroll={(event) => {
        const transcript = event.currentTarget;
        shouldFollowRef.current =
          transcript.scrollHeight - transcript.scrollTop - transcript.clientHeight <= 96;
      }}
    >
      {turns.map((turn, index) => (
        <TranscriptTurn
          key={`history-${index + 1}`}
          state={turn as Exclude<LiveAnswerState, { status: 'idle' }>}
          number={index + 1}
          active={false}
          feedbackMode={feedbackMode}
          onSubmitFeedback={onSubmitFeedback}
        />
      ))}
      {state.status !== 'idle' ? (
        <TranscriptTurn
          state={state}
          number={turns.length + 1}
          active
          onRetry={onRetry}
          feedbackMode={feedbackMode}
          onSubmitFeedback={onSubmitFeedback}
          versions={versions}
          selectedVersionIndex={selectedVersionIndex}
          isRegenerating={isRegenerating}
          onSelectVersion={onSelectVersion}
          onRegenerate={onRegenerate}
        />
      ) : null}
    </div>
  );
}
