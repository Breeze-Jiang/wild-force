'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import styles from './portal-shell.module.css';

export function BrandLanding() {
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);

  function openPortal() {
    if (leaving) return;
    setLeaving(true);

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      router.push('/login');
      return;
    }

    window.setTimeout(() => router.push('/login'), 220);
  }

  return (
    <section
      className={styles.landing}
      aria-labelledby="landing-title"
      data-leaving={leaving}
    >
      <p className={styles.eyebrow}>THE INNER FRONTIER / 内在边界</p>
      <h1 id="landing-title">AWAKEN THE FORCE WITHIN</h1>
      <p className={styles.copy}>
        让证据穿过噪音。
        <br />
        和阿野一起，更清楚地训练。
      </p>
      <button
        type="button"
        className={styles.openButton}
        onClick={openPortal}
        disabled={leaving}
      >
        OPEN <span aria-hidden="true">↗</span>
      </button>
      <p className={styles.foot}>WILD FORCE · EST. 2026</p>
    </section>
  );
}
