'use client';

import { useRef, useState } from 'react';
import type { FeedbackReason, FeedbackSubmission } from '@wild-force/contracts/feedback';
import type {
  LiveAnswerMetadata,
  LiveChatCitation,
} from '@wild-force/contracts/live-chat';
import { buildPageMemoryFeedbackSubmission } from './feedback-submission';
import { Button } from '../../components/ui/button';
import { Checkbox } from '../../components/ui/checkbox';
import { Textarea } from '../../components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../components/ui/dialog';
import styles from './chat-welcome.module.css';

const FEEDBACK_REASONS: readonly FeedbackReason[] = [
  '内容错误',
  '依据不足',
  '没有回答问题',
  '难以理解',
  '存在风险',
];

type Vote = 'up' | 'down';
export type FeedbackPersistenceMode = 'page' | 'demo' | 'persistent';

function buildCopyText(
  question: string,
  answer: string,
  citations: readonly LiveChatCitation[],
) {
  return [
    question,
    answer,
    ...(citations.length === 0
      ? []
      : [
          '来源',
          ...citations.map(
            (source) =>
              `${source.institution} — ${source.title}\n${source.url}`,
          ),
        ]),
  ].join('\n\n');
}

export function LiveAnswerActions({
  question,
  answerId,
  answer,
  citations,
  metadata,
  feedbackMode,
  onSubmitFeedback,
}: {
  question: string;
  answerId: string;
  answer: string;
  citations: readonly LiveChatCitation[];
  metadata: LiveAnswerMetadata;
  feedbackMode: FeedbackPersistenceMode;
  onSubmitFeedback: ((submission: FeedbackSubmission) => Promise<void>) | undefined;
}) {
  const [vote, setVote] = useState<Vote | null>(null);
  const [pendingVote, setPendingVote] = useState<Vote>('up');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedReasons, setSelectedReasons] = useState<Set<FeedbackReason>>(
    () => new Set(),
  );
  const [note, setNote] = useState('');
  const [purposeAcknowledged, setPurposeAcknowledged] = useState(false);
  const [feedbackError, setFeedbackError] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const submissionRef = useRef<FeedbackSubmission | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstReasonRef = useRef<HTMLButtonElement>(null);
  const purposeRef = useRef<HTMLButtonElement>(null);
  const activeTriggerRef = useRef<HTMLButtonElement | null>(null);
  const upTriggerRef = useRef<HTMLButtonElement>(null);
  const downTriggerRef = useRef<HTMLButtonElement>(null);

  function openDialog(nextVote: Vote) {
    activeTriggerRef.current =
      nextVote === 'up' ? upTriggerRef.current : downTriggerRef.current;
    setPendingVote(nextVote);
    setPurposeAcknowledged(false);
    submissionRef.current = null;
    setFeedbackError('');
    setDialogOpen(true);
  }

  function closeDialog() {
    setDialogOpen(false);
    setFeedbackError('');
    window.setTimeout(() => activeTriggerRef.current?.focus(), 0);
  }

  async function copyAnswer() {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('clipboard denied');
      await navigator.clipboard.writeText(
        buildCopyText(question, answer, citations),
      );
      setAnnouncement('回答已复制');
    } catch {
      setAnnouncement('复制失败，请手动选择文字复制');
    }
  }

  async function submitFeedback() {
    if (pendingVote === 'down' && selectedReasons.size === 0) {
      setFeedbackError('请至少选择一个改进原因');
      firstReasonRef.current?.focus();
      return;
    }
    if (!purposeAcknowledged) {
      setFeedbackError('请先确认反馈用途');
      purposeRef.current?.focus();
      return;
    }

    try {
      submissionRef.current ??= buildPageMemoryFeedbackSubmission({
          feedbackId: `feedback-${Date.now()}`,
          answerId,
          question,
          answer,
          vote: pendingVote,
          reasons:
            pendingVote === 'down' ? [...selectedReasons] : [],
          note: pendingVote === 'down' ? note : '',
          citations,
          modelVersion: metadata.modelVersion,
          knowledgeVersion: metadata.knowledgeVersion,
          purposeAcknowledged,
          submittedAt: new Date().toISOString(),
        });
      if (onSubmitFeedback) {
        await onSubmitFeedback(submissionRef.current);
      }
      setVote(pendingVote);
      setAnnouncement(
        feedbackMode === 'persistent'
          ? '反馈已提交，用于改进回答质量'
          : feedbackMode === 'demo'
            ? '反馈已进入本地演示审核队列，刷新后清空'
            : '反馈已记录在当前页面，刷新后清空',
      );
      closeDialog();
    } catch (error) {
      setFeedbackError(
        error instanceof Error && error.message
          ? error.message
          : '反馈内容无法验证，请检查后重试',
      );
    }
  }

  return (
    <section className={styles.answerActions} aria-label="回答操作">
      <div>
        <Button type="button" variant="ghost" onClick={() => void copyAnswer()}>
          复制回答
        </Button>
        <Button
          ref={upTriggerRef}
          type="button"
          variant="ghost"
          aria-pressed={vote === 'up'}
          onClick={() => openDialog('up')}
        >
          有帮助
        </Button>
        <Button
          ref={downTriggerRef}
          type="button"
          variant="ghost"
          aria-pressed={vote === 'down'}
          onClick={() => openDialog('down')}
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
                <small>
                  {feedbackMode === 'persistent'
                    ? '提交后将上传本轮问题、回答、来源与版本信息'
                    : feedbackMode === 'demo'
                      ? '账号演示写入本地内存审核队列，刷新后清空'
                      : '仅保存在当前页面，不会上传'}
                </small>
                <DialogTitle ref={headingRef} tabIndex={-1}>
                  {pendingVote === 'up'
                    ? '确认这条回答有帮助'
                    : '告诉我们哪里需要改进'}
                </DialogTitle>
              </div>
              <Button type="button" variant="ghost" onClick={closeDialog}>
                关闭反馈
              </Button>
            </DialogHeader>
            <DialogDescription className="sr-only">反馈提交前需要确认用途。</DialogDescription>

            {pendingVote === 'down' ? (
              <fieldset>
                <legend>选择至少一个原因</legend>
                {FEEDBACK_REASONS.map((reason, index) => (
                  <label key={reason}>
                    <Checkbox
                      ref={index === 0 ? firstReasonRef : undefined}
                      checked={selectedReasons.has(reason)}
                      onCheckedChange={(checked) => {
                        submissionRef.current = null;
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
            ) : null}

            {pendingVote === 'down' ? (
              <label className={styles.feedbackNote}>
                补充说明（可选）
                <Textarea
                  rows={3}
                  maxLength={1000}
                  value={note}
                  onChange={(event) => {
                    submissionRef.current = null;
                    setNote(event.target.value);
                  }}
                />
              </label>
            ) : null}

            <label className={styles.feedbackPurpose}>
              <Checkbox
                ref={purposeRef}
                checked={purposeAcknowledged}
                onCheckedChange={(checked) => {
                  submissionRef.current = null;
                  setPurposeAcknowledged(checked === true);
                  setFeedbackError('');
                }}
              />
              {feedbackMode === 'persistent'
                ? '我知道这份反馈及其关联问答、来源和版本信息将上传，用于改进回答质量。'
                : '我知道这份反馈将用于改进回答质量；当前数据刷新后清空。'}
            </label>

            <p className={styles.error} role="alert">
              {feedbackError}
            </p>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={closeDialog}>
                取消
              </Button>
              <Button type="button" variant="primary" onClick={submitFeedback}>
                {feedbackMode === 'persistent'
                  ? '提交反馈'
                  : feedbackMode === 'demo'
                    ? '提交演示反馈'
                    : '提交本地反馈'}
              </Button>
            </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
