'use client';

import { DEMO_CHAT_QUESTION } from '@wild-force/contracts/demo-chat';
import type { DemoAnswerBlock } from '@wild-force/contracts/demo-chat';
import type { DemoAnswerState } from './demo-answer-reducer';
import { AnswerActions } from './answer-actions';
import { AnswerSources } from './answer-sources';
import styles from './chat-welcome.module.css';

const PROMPTS = [
  ['训练频率', DEMO_CHAT_QUESTION],
  ['动作误区', '深蹲时膝盖到底能不能超过脚尖？'],
  ['基础饮食', '力量训练后一定要喝蛋白粉吗？'],
  ['观点核验', '帮我比较两个互相矛盾的健身说法。'],
] as const;

type ChatTranscriptProps = {
  state: DemoAnswerState;
  onSelectPrompt: (question: string) => void;
  onRetry: () => void;
};

function AnswerBlock({ block }: { block: DemoAnswerBlock }) {
  return (
    <section className={styles.answerBlock} data-answer-block={block.id}>
      {block.title ? <h2>{block.title}</h2> : null}
      {block.kind === 'lead'
        ? block.paragraphs.map((paragraph, index) => (
            <p
              key={paragraph}
              className={index === 0 ? styles.answerLead : undefined}
            >
              {paragraph}
            </p>
          ))
        : null}
      {block.bullets.length > 0 ? (
        <ul>
          {block.bullets.map((bullet) => (
            <li key={bullet}>{bullet}</li>
          ))}
        </ul>
      ) : null}
      {block.kind === 'boundary' ? (
        <div className={styles.boundary}>
          <b>一般信息边界</b>
          {block.paragraphs.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </div>
      ) : null}
    </section>
  );
}

export function ChatTranscript({
  state,
  onSelectPrompt,
  onRetry,
}: ChatTranscriptProps) {
  if (state.status === 'idle') {
    return (
      <div className={styles.welcome}>
        <p>ASK. VERIFY. MOVE.</p>
        <h1>今天想弄明白什么？</h1>
        <div className={styles.prompts} aria-label="推荐问题">
          {PROMPTS.map(([label, question]) => (
            <button
              key={question}
              type="button"
              onClick={() => onSelectPrompt(question)}
            >
              <span>{label}</span>
              <b>{question}</b>
              <i aria-hidden="true">↗</i>
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <article className={styles.transcript}>
      <header className={styles.question} data-user-question>
        <p>QUESTION / 01</p>
        <h1>{state.question}</h1>
      </header>
      <section
        className={styles.answer}
        data-answer
        data-answer-status={state.status}
        aria-label="阿野演示回答"
      >
        <header className={styles.answerHeader}>
          <p>AYE / DEMO RESPONSE</p>
          <span>静态演示依据 · 尚未接入知识库</span>
        </header>
        {state.status === 'generating' ? (
          <span className={styles.progress} aria-hidden="true" />
        ) : null}
        {state.blocks.map((block) => (
          <AnswerBlock key={block.id} block={block} />
        ))}
        {state.status === 'stopped' || state.status === 'failed' ? (
          <div className={styles.partialState}>
            <b>
              {state.status === 'stopped' ? '回答已停止' : '回答未完成'}
            </b>
            <p>
              {state.status === 'stopped'
                ? '已保留当前内容，可以从同一问题重新尝试。'
                : state.message}
            </p>
            <button type="button" onClick={onRetry}>
              重新尝试
            </button>
          </div>
        ) : null}
        {state.status === 'complete' ? (
          <>
            <AnswerSources sources={state.sources} />
            <AnswerActions
              question={state.question}
              blocks={state.blocks}
              sources={state.sources}
            />
          </>
        ) : null}
      </section>
    </article>
  );
}
