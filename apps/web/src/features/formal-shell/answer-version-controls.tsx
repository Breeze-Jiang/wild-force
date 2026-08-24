'use client';

import styles from './chat-welcome.module.css';
import { Button } from '../../components/ui/button';

export function AnswerVersionControls({
  current,
  total,
  generating,
  ready = true,
  onPrevious,
  onNext,
  onRegenerate,
}: {
  current: number;
  total: number;
  generating: boolean;
  ready?: boolean;
  onPrevious: () => void;
  onNext: () => void;
  onRegenerate: () => void;
}) {
  const atLimit = total >= 10;
  return (
    <div className={styles.versionControls} aria-label="回答版本">
      {total > 1 ? (
        <div>
          <Button size="icon" variant="ghost" type="button" aria-label="查看上一版回答" title="上一版" disabled={generating || current <= 1} onClick={onPrevious}>←</Button>
          <span aria-live="polite">{current} / {total}</span>
          <Button size="icon" variant="ghost" type="button" aria-label="查看下一版回答" title="下一版" disabled={generating || current >= total} onClick={onNext}>→</Button>
        </div>
      ) : null}
      <Button variant="outline" type="button" disabled={!ready || generating || atLimit} onClick={onRegenerate}>
        {generating ? '正在重新生成' : atLimit ? '已保留 10 个版本' : '重新生成'}
      </Button>
    </div>
  );
}
