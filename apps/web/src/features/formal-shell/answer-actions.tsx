'use client';

import { useEffect, useRef, useState } from 'react';
import type {
  DemoAnswerBlock,
  DemoSource,
} from '@wild-force/contracts/demo-chat';
import { trapFocus } from './focus-trap';
import styles from './chat-welcome.module.css';

const FEEDBACK_REASONS = [
  '内容错误',
  '依据不足',
  '没有回答问题',
  '难以理解',
  '存在风险',
] as const;

type FeedbackReason = (typeof FEEDBACK_REASONS)[number];

function buildCopyText(
  question: string,
  blocks: DemoAnswerBlock[],
  sources: [DemoSource, DemoSource],
) {
  const answer = blocks.flatMap((block) => [
    ...(block.title ? [block.title] : []),
    ...block.paragraphs,
    ...block.bullets.map((bullet) => `- ${bullet}`),
  ]);
  return [
    question,
    ...answer,
    '来源',
    ...sources.map((source) => `${source.institution} — ${source.title}`),
  ].join('\n\n');
}

export function AnswerActions({
  question,
  blocks,
  sources,
}: {
  question: string;
  blocks: DemoAnswerBlock[];
  sources: [DemoSource, DemoSource];
}) {
  const [vote, setVote] = useState<'up' | 'down' | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedReasons, setSelectedReasons] = useState<Set<FeedbackReason>>(
    () => new Set(),
  );
  const [note, setNote] = useState('');
  const [feedbackError, setFeedbackError] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const dialogRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstReasonRef = useRef<HTMLInputElement>(null);
  const downTriggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!dialogOpen) return;
    headingRef.current?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') closeDialog();
      else if (dialogRef.current) trapFocus(dialogRef.current, event);
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [dialogOpen]);

  function closeDialog() {
    setDialogOpen(false);
    setFeedbackError('');
    window.setTimeout(() => downTriggerRef.current?.focus(), 0);
  }

  async function copyAnswer() {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('clipboard denied');
      await navigator.clipboard.writeText(
        buildCopyText(question, blocks, sources),
      );
      setAnnouncement('回答已复制');
    } catch {
      setAnnouncement('复制失败，请手动选择文字复制');
    }
  }

  function submitFeedback() {
    if (selectedReasons.size === 0) {
      setFeedbackError('请至少选择一个原因');
      firstReasonRef.current?.focus();
      return;
    }
    setVote('down');
    setAnnouncement('已记录在当前页面，刷新后清空');
    closeDialog();
  }

  return (
    <section className={styles.answerActions} aria-label="回答操作">
      <div>
        <button type="button" onClick={() => void copyAnswer()}>
          复制回答
        </button>
        <button
          type="button"
          aria-pressed={vote === 'up'}
          onClick={() => {
            setVote('up');
            setAnnouncement('已记录为有帮助，刷新后清空');
          }}
        >
          有帮助
        </button>
        <button
          ref={downTriggerRef}
          type="button"
          aria-pressed={vote === 'down'}
          onClick={() => {
            setFeedbackError('');
            setDialogOpen(true);
          }}
        >
          需改进
        </button>
      </div>
      <p role="status" aria-live="polite">
        {announcement}
      </p>

      {dialogOpen ? (
        <div className={styles.dialogBackdrop}>
          <div
            ref={dialogRef}
            className={styles.feedbackDialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="feedback-heading"
          >
            <header>
              <div>
                <small>本地演示，不会上传</small>
                <h2 id="feedback-heading" ref={headingRef} tabIndex={-1}>
                  告诉我们哪里需要改进
                </h2>
              </div>
              <button type="button" onClick={closeDialog}>
                关闭反馈
              </button>
            </header>
            <fieldset>
              <legend>选择至少一个原因</legend>
              {FEEDBACK_REASONS.map((reason, index) => (
                <label key={reason}>
                  <input
                    ref={index === 0 ? firstReasonRef : undefined}
                    type="checkbox"
                    checked={selectedReasons.has(reason)}
                    onChange={(event) => {
                      setFeedbackError('');
                      setSelectedReasons((current) => {
                        const next = new Set(current);
                        if (event.target.checked) next.add(reason);
                        else next.delete(reason);
                        return next;
                      });
                    }}
                  />
                  {reason}
                </label>
              ))}
            </fieldset>
            <label className={styles.feedbackNote}>
              补充说明（可选）
              <textarea
                rows={3}
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
            </label>
            <p className={styles.error} role="alert">
              {feedbackError}
            </p>
            <footer>
              <button type="button" onClick={closeDialog}>
                取消
              </button>
              <button type="button" onClick={submitFeedback}>
                提交本地反馈
              </button>
            </footer>
          </div>
        </div>
      ) : null}
    </section>
  );
}
