'use client';

import { useState } from 'react';
import type { DemoSource } from '@wild-force/contracts/demo-chat';
import styles from './chat-welcome.module.css';
import { Button } from '../../components/ui/button';

export function AnswerSources({
  sources,
}: {
  sources: [DemoSource, DemoSource];
}) {
  const [open, setOpen] = useState(false);

  return (
    <section className={styles.sources}>
      <Button
        type="button"
        variant="ghost"
        className={styles.sourcesToggle}
        aria-label={open ? '收起 2 条来源' : '展开 2 条来源'}
        aria-expanded={open}
        aria-controls="demo-answer-sources"
        onClick={() => setOpen((value) => !value)}
      >
        <span>SOURCES / 02</span>
        <span>{open ? '收起' : '展开'}</span>
      </Button>
      {open ? (
        <div
          id="demo-answer-sources"
          className={styles.sourceGrid}
          role="region"
          aria-label="静态演示来源"
        >
          {sources.map((source) => (
            <article key={source.id} className={styles.sourceItem}>
              <small>静态演示引用</small>
              <h3>{source.institution}</h3>
              <p>{source.title}</p>
              <dl>
                <div>
                  <dt>出版信息</dt>
                  <dd>{source.publication}</dd>
                </div>
                <div>
                  <dt>来源类型</dt>
                  <dd>{source.sourceType}</dd>
                </div>
                <div>
                  <dt>标识</dt>
                  <dd>{source.identifier}</dd>
                </div>
                <div>
                  <dt>支持的判断</dt>
                  <dd>{source.supportedClaim}</dd>
                </div>
              </dl>
              <a
                href={source.url}
                target="_blank"
                rel="noreferrer noopener"
              >
                查看 {source.institution} 原始资料
              </a>
            </article>
          ))}
        </div>
      ) : null}
    </section>
  );
}
