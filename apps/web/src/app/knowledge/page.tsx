import type { Metadata } from 'next';
import Link from 'next/link';
import { KnowledgeSearch } from '../../features/knowledge/knowledge-search';
import styles from '../../features/knowledge/knowledge.module.css';

export const metadata: Metadata = {
  title: '已审核知识检索',
  description: '检索野性力量已经审核并正式发布的健身知识。',
};

export default function KnowledgePage() {
  return (
    <main className={styles.pageShell}>
      <a className={styles.skipLink} href="#knowledge-main">
        跳到知识检索
      </a>
      <header className={styles.pageHeader}>
        <Link className={styles.brand} href="/" aria-label="返回野性力量首页">
          <span>WF</span>
          <strong>WILD FORCE</strong>
        </Link>
        <div className={styles.headerMode}>
          <span>CURATED KNOWLEDGE</span>
          <small>已审核内容优先</small>
        </div>
        <Link className={styles.chatLink} href="/chat?identity=guest">
          返回阿野
        </Link>
      </header>

      <KnowledgeSearch />

      <footer className={styles.pageFooter}>
        <span>WILD FORCE / KNOWLEDGE DESK</span>
        <span>只展示活动快照中的已发布内容</span>
      </footer>
    </main>
  );
}
