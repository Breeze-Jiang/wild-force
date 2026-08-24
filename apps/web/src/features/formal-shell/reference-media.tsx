'use client';

import type { LiveChatReferenceMedia } from '@wild-force/contracts/live-chat';
import styles from './chat-welcome.module.css';

type ReferenceMediaProps = {
  media: LiveChatReferenceMedia[];
  label?: string;
};

export function ReferenceMedia({ media, label = '相关参考' }: ReferenceMediaProps) {
  if (media.length === 0) return null;
  return (
    <section className={styles.mediaSection} aria-label={label} data-reference-media>
      <div className={styles.mediaHeader}>
        <p>{label}</p>
        <span>已审核动作示例</span>
      </div>
      <div className={styles.mediaGrid}>
        {media.map((item) => (
          <article className={styles.mediaCard} key={item.mediaId}>
            <div className={styles.mediaPlaceholder} aria-hidden="true">REFERENCE / 01</div>
            <div className={styles.mediaCardBody}>
              <p className={styles.mediaCreator}>{item.creatorName}</p>
              <h3>{item.title}</h3>
              <p>{item.summaryZh}</p>
              <dl>
                <div>
                  <dt>用途</dt>
                  <dd>{item.purpose}</dd>
                </div>
                <div>
                  <dt>观点关系</dt>
                  <dd>{item.conflictState === 'different' ? '存在观点差异，请以权威资料为准' : item.conflictState === 'aligned' ? '与当前回答方向一致' : '仅作动作参考'}</dd>
                </div>
              </dl>
              <a href={item.originalUrl} target="_blank" rel="noreferrer noopener" aria-label={`打开 ${item.creatorName} 的 ${item.title} 原页面`}>
                打开抖音原页面 <span aria-hidden="true">↗</span>
              </a>
            </div>
          </article>
        ))}
      </div>
      <p className={styles.mediaDisclaimer}>仅供动作学习参考；如有不适，请停止并咨询正规医疗机构。</p>
    </section>
  );
}
