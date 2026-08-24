'use client';

import { useRef, useState } from 'react';
import type {
  DemoAnswerBlock,
  DemoSource,
} from '@wild-force/contracts/demo-chat';
import { Button } from '../../components/ui/button';
import { Checkbox } from '../../components/ui/checkbox';
import { Textarea } from '../../components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../components/ui/dialog';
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
  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstReasonRef = useRef<HTMLButtonElement>(null);
  const downTriggerRef = useRef<HTMLButtonElement>(null);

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
        <Button type="button" variant="ghost" onClick={() => void copyAnswer()}>
          复制回答
        </Button>
        <Button
          type="button"
          variant="ghost"
          aria-pressed={vote === 'up'}
          onClick={() => {
            setVote('up');
            setAnnouncement('已记录为有帮助，刷新后清空');
          }}
        >
          有帮助
        </Button>
        <Button
          ref={downTriggerRef}
          type="button"
          variant="ghost"
          aria-pressed={vote === 'down'}
          onClick={() => {
            setFeedbackError('');
            setDialogOpen(true);
          }}
        >
          需改进
        </Button>
      </div>
      <p role="status" aria-live="polite">
        {announcement}
      </p>

      <Dialog open={dialogOpen} onOpenChange={(open) => { if (!open) closeDialog(); }}>
        <DialogContent className={styles.feedbackDialog} onOpenAutoFocus={(event) => { event.preventDefault(); headingRef.current?.focus(); }}>
            <DialogHeader>
              <div>
                <small>本地演示，不会上传</small>
                <DialogTitle ref={headingRef} tabIndex={-1}>
                  告诉我们哪里需要改进
                </DialogTitle>
              </div>
              <Button type="button" variant="ghost" onClick={closeDialog}>
                关闭反馈
              </Button>
            </DialogHeader>
            <DialogDescription className="sr-only">请选择反馈原因后提交。</DialogDescription>
            <fieldset>
              <legend>选择至少一个原因</legend>
              {FEEDBACK_REASONS.map((reason, index) => (
                <label key={reason}>
                  <Checkbox
                    ref={index === 0 ? firstReasonRef : undefined}
                    checked={selectedReasons.has(reason)}
                    onCheckedChange={(checked) => {
                      setFeedbackError('');
                      setSelectedReasons((current) => {
                        const next = new Set(current);
                        if (checked === true) next.add(reason);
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
              <Textarea
                rows={3}
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
            </label>
            <p className={styles.error} role="alert">
              {feedbackError}
            </p>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={closeDialog}>
                取消
              </Button>
              <Button type="button" variant="primary" onClick={submitFeedback}>
                提交本地反馈
              </Button>
            </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
