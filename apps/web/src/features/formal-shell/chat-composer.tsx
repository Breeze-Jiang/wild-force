'use client';

import { forwardRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Button } from '../../components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../components/ui/select';
import { Textarea } from '../../components/ui/textarea';
import styles from './chat-welcome.module.css';

type ChatComposerProps = {
  value: string;
  generating: boolean;
  announcement: string;
  onChange: (value: string) => void;
  onSubmit: (question: string) => void;
  onStop: () => void;
  models?: readonly { id: string; label: string; provider: string; model: string }[];
  modelId?: string;
  onModelChange?: (modelId: string) => void;
  onAddCustomModel?: () => void;
};

type FieldError = { value: string; message: string } | null;

export const ChatComposer = forwardRef<HTMLTextAreaElement, ChatComposerProps>(
  function ChatComposer(
    {
      value,
      generating,
      announcement,
      onChange,
      onSubmit,
      onStop,
      models = [],
      modelId = '',
      onModelChange,
      onAddCustomModel,
    },
    ref,
  ) {
    const [fieldError, setFieldError] = useState<FieldError>(null);
    const visibleError = fieldError?.value === value ? fieldError.message : '';

    function submit(event: FormEvent<HTMLFormElement>) {
      event.preventDefault();
      const question = value.trim();
      if (!question) {
        setFieldError({ value, message: '请先输入一个健身问题' });
        if (typeof ref === 'object') ref?.current?.focus();
        return;
      }
      if (question.length > 2000) {
        setFieldError({ value, message: '问题最多 2000 个字符。' });
        if (typeof ref === 'object') ref?.current?.focus();
        return;
      }
      setFieldError(null);
      onSubmit(question);
    }

    return (
      <form className={styles.composer} onSubmit={submit}>
        <label className="sr-only" htmlFor="chat-input">
          向阿野提问
        </label>
        <Textarea
          id="chat-input"
          ref={ref}
          value={value}
          placeholder="输入你的健身问题"
          rows={2}
          aria-describedby="composer-error composer-status"
          disabled={generating}
          onChange={(event) => {
            setFieldError(null);
            onChange(event.target.value);
          }}
        />
        {generating ? (
          <Button
            type="button"
            variant="danger"
            onClick={(event) => {
              event.preventDefault();
              onStop();
            }}
          >
            停止生成
          </Button>
        ) : (
          <Button type="submit" variant="primary">发送</Button>
        )}
        <div className={styles.composerMeta} aria-hidden="true">
          <span>{generating ? 'STREAMING / RUNNING' : 'READY / ASK AYE'}</span>
          <span>{value.length} / 2000</span>
        </div>
        {models.length > 0 ? (
          <label className={styles.modelPicker}>
            <span>模型</span>
            <Select value={modelId} onValueChange={(next) => onModelChange?.(next)} disabled={generating}>
              <SelectTrigger className={styles.modelSelect} aria-label="模型"><SelectValue placeholder="选择模型" /></SelectTrigger>
              <SelectContent>{models.map((model) => <SelectItem key={model.id} value={model.id}>{model.label} · {model.model}</SelectItem>)}</SelectContent>
            </Select>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className={styles.modelAdd}
              onClick={onAddCustomModel}
            >
              + 添加自定义模型
            </Button>
          </label>
        ) : null}
        <p id="composer-error" className={styles.error} role="alert">
          {visibleError}
        </p>
        <p
          id="composer-status"
          className={styles.status}
          role="status"
          aria-live="polite"
        >
          {announcement}
        </p>
      </form>
    );
  },
);
