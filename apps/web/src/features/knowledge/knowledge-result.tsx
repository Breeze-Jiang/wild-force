'use client';

import { useState } from 'react';
import type {
  KnowledgeSearchResponse,
  PublishedSourceRecord,
} from '@wild-force/contracts/knowledge';
import styles from './knowledge.module.css';
import { Button } from '../../components/ui/button';

const evidenceStrengthLabels = {
  high: '高',
  moderate: '中等',
  limited: '有限',
} as const;

const topicLabels: Record<string, string> = {
  'training-frequency': '训练频率',
  'training-volume': '训练量',
  'training-intensity': '训练强度',
  'progressive-overload': '渐进增加负荷',
  'exercise-learning': '动作学习',
  'rest-intervals': '组间休息',
  'warm-up': '热身',
  recovery: '恢复',
  sleep: '睡眠',
  'fat-loss': '减脂',
  'muscle-gain': '增肌',
  protein: '蛋白质',
  supplements: '常见补剂',
};

const claimTypeLabels: Record<string, string> = {
  recommendation: '建议',
  explanation: '原理解释',
  technique: '动作技术',
  uncertainty: '证据不确定性',
  'safety-boundary': '安全边界',
};

const sourceKindLabels: Record<string, string> = {
  'official-web': '官方网站',
  guideline: '指南 / 指导文件',
  'position-stand': '立场声明',
  'systematic-review': '系统综述',
  research: '研究论文',
};

const movementLabels: Record<string, string> = {
  squat: '深蹲',
  'hinge-deadlift': '髋铰链 / 硬拉',
  'bench-press': '卧推',
  row: '划船',
  'vertical-pull': '垂直拉',
  'overhead-press': '过顶推举',
  'split-squat-lunge': '分腿蹲 / 弓步',
};

function displayLabel(labels: Record<string, string>, value: string) {
  return labels[value] ?? value;
}

function SourceDisclosure({
  claimId,
  sources,
}: {
  claimId: string;
  sources: PublishedSourceRecord[];
}) {
  const [open, setOpen] = useState(false);
  const regionId = `knowledge-sources-${claimId}`;

  return (
    <section className={styles.sources}>
      <Button
        type="button"
        variant="ghost"
        className={styles.sourcesToggle}
        aria-expanded={open}
        aria-controls={regionId}
        aria-label={`${open ? '收起' : '展开'} ${sources.length} 条权威来源`}
        onClick={() => setOpen((value) => !value)}
      >
        <span>SOURCES / {String(sources.length).padStart(2, '0')}</span>
        <span>{open ? '收起' : '展开'}</span>
      </Button>
      {open ? (
        <div id={regionId} className={styles.sourceGrid} role="region" aria-label="权威来源">
          {sources.map((source) => (
            <article key={source.id} className={styles.sourceItem}>
              <p>权威来源 · Tier {source.tier}</p>
              <h3>{source.title}</h3>
              <dl>
                <div>
                  <dt>机构 / 作者</dt>
                  <dd>{source.authorsOrInstitution.join(' / ')}</dd>
                </div>
                <div>
                  <dt>版本 / 日期</dt>
                  <dd>{source.publicationLabel ?? '原始页面未提供'}</dd>
                </div>
                <div>
                  <dt>资料类型</dt>
                  <dd>{displayLabel(sourceKindLabels, source.kind)}</dd>
                </div>
                <div>
                  <dt>适用范围</dt>
                  <dd>{source.applicability.join('；')}</dd>
                </div>
              </dl>
              <a href={source.originalUrl} target="_blank" rel="noreferrer noopener">
                查看原始资料
              </a>
            </article>
          ))}
        </div>
      ) : null}
    </section>
  );
}

function OutcomeState({
  label,
  title,
  message,
  danger = false,
}: {
  label: string;
  title: string;
  message: string;
  danger?: boolean;
}) {
  return (
    <section className={danger ? styles.safetyState : styles.emptyState}>
      <p>{label}</p>
      <h2>{title}</h2>
      <span>{message}</span>
    </section>
  );
}

export function KnowledgeResult({
  response,
}: {
  response: KnowledgeSearchResponse;
}) {
  if (response.outcome === 'insufficient-evidence') {
    return (
      <OutcomeState
        label="EVIDENCE GAP"
        title="当前证据不足"
        message={response.message}
      />
    );
  }
  if (response.outcome === 'medical-safety-boundary') {
    return (
      <OutcomeState
        label="SAFETY FIRST"
        title="医疗安全边界"
        message={response.message}
        danger
      />
    );
  }

  return (
    <section className={styles.results} data-knowledge-result>
      <header className={styles.resultHeader}>
        <div>
          <p>KNOWLEDGE BASE / {response.snapshotVersion}</p>
          <h2>知识库依据</h2>
        </div>
        <span>已发布快照 · 已审核内容</span>
      </header>

      {response.results.map((result, index) => (
        <article key={result.claim.id} className={styles.resultArticle}>
          <div className={styles.resultIndex} aria-hidden="true">
            {String(index + 1).padStart(2, '0')}
          </div>
          <div className={styles.resultBody}>
            <p className={styles.topicLabel}>
              {displayLabel(topicLabels, result.claim.topic)}
            </p>
            <h2>{result.claim.statementZh}</h2>
            <div className={styles.evidenceMeta}>
              <span>
                证据强度：{evidenceStrengthLabels[result.claim.evidenceStrength]}
              </span>
              <span>
                结论类型：
                {displayLabel(claimTypeLabels, result.claim.claimType)}
              </span>
              <span>相关来源：{result.sources.length}</span>
            </div>

            <section className={styles.scopeSection}>
              <h3>适用范围</h3>
              <dl>
                <div>
                  <dt>人群</dt>
                  <dd>{result.claim.population.join('；')}</dd>
                </div>
                <div>
                  <dt>条件</dt>
                  <dd>{result.claim.conditions.join('；') || '无附加条件'}</dd>
                </div>
                <div>
                  <dt>不适用</dt>
                  <dd>{result.claim.exclusions.join('；') || '未单独列出'}</dd>
                </div>
              </dl>
            </section>

            <SourceDisclosure claimId={result.claim.id} sources={result.sources} />

            {result.creatorViewpoints.length > 0 ? (
              <section className={styles.creatorSection}>
                <header>
                  <p>CREATOR VIEWPOINTS</p>
                  <h3>已核验的博主观点</h3>
                </header>
                {result.creatorViewpoints.map((viewpoint) => (
                  <article key={viewpoint.id}>
                    <h4>{viewpoint.title}</h4>
                    <p>{viewpoint.summaryZh}</p>
                    <a
                      href={viewpoint.originalUrl}
                      target="_blank"
                      rel="noreferrer noopener"
                    >
                      查看博主原始分享
                    </a>
                  </article>
                ))}
              </section>
            ) : null}

            {result.actionDemos.length > 0 ? (
              <section className={styles.demoSection}>
                <header>
                  <p>MOVEMENT DEMOS</p>
                  <h3>动作演示</h3>
                </header>
                {result.actionDemos.map((demo) => (
                  <article key={demo.id}>
                    <div>
                      <span>
                        {displayLabel(movementLabels, demo.movementId)}
                      </span>
                      <h4>{demo.visibleTitle}</h4>
                      <p>{demo.purpose}</p>
                    </div>
                    <ol>
                      {demo.stepSummary.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                    <p className={styles.safetyNote}>
                      安全提示：{demo.safetyNotes.join('；')}
                    </p>
                    <a href={demo.originalUrl} target="_blank" rel="noreferrer noopener">
                      打开原始动作演示
                    </a>
                  </article>
                ))}
              </section>
            ) : null}
          </div>
        </article>
      ))}
    </section>
  );
}
