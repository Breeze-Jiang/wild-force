'use client';

import type { ReactNode } from 'react';
import styles from './portal-shell.module.css';
import { WolfStage } from './wolf-stage';

export function PortalShell({ children }: { children: ReactNode }) {
  return (
    <main className={styles.shell}>
      <header className={styles.topRail}>
        <span className={styles.brand}>WILD FORCE</span>
        <span>AYE / FITNESS KNOWLEDGE AGENT</span>
        <span>
          <i className={styles.statusDot} aria-hidden="true" /> PORTAL ONLINE
        </span>
      </header>
      <div className={styles.grid}>
        <div className={styles.routeContent}>{children}</div>
        <WolfStage />
      </div>
      <footer className={styles.bottomRail}>
        <span>WILD FORCE / AYE</span>
        <span>BUILD THE BODY · QUESTION THE NOISE</span>
        <span>LOCAL / SIMULATED ACCESS</span>
      </footer>
    </main>
  );
}
