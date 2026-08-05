'use client';

import { DEMO_CHAT_QUESTION } from '@wild-force/contracts/demo-chat';
import { forwardRef, useState } from 'react';
import type { FormEvent } from 'react';
import styles from './chat-welcome.module.css';

type ChatComposerProps = {
  value: string;
  generating: boolean;
  announcement: string;
  onChange: (value: string) => void;
  onSupportedSubmit: (question: typeof DEMO_CHAT_QUESTION) => void;
  onStop: () => void;
};

type FieldError = { value: string; message: string } | null;

export const ChatComposer = forwardRef<HTMLTextAreaElement, ChatComposerProps>(
  function ChatComposer(
    {
      value,
      generating,
      announcement,
      onChange,
      onSupportedSubmit,
      onStop,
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
      if (question !== DEMO_CHAT_QUESTION) {
        setFieldError({
          value,
          message:
            '当前切片仅演示“新手一周练几次力量训练合适？”，不会用固定内容回答其他问题。',
        });
        if (typeof ref === 'object') ref?.current?.focus();
        return;
      }
      setFieldError(null);
      onSupportedSubmit(DEMO_CHAT_QUESTION);
    }

    return (
      <form className={styles.composer} onSubmit={submit}>
        <label className="sr-only" htmlFor="chat-input">
          向阿野提问
        </label>
        <textarea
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
          <button
            type="button"
            onClick={(event) => {
              event.preventDefault();
              onStop();
            }}
          >
            停止生成
          </button>
        ) : (
          <button type="submit">发送</button>
        )}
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
