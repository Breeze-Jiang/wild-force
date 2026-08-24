'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { Button } from '../../components/ui/button';
import styles from './portal-shell.module.css';

const SOURCE_LANDING_URL = '/source-landing';

export function BrandLanding() {
  const router = useRouter();
  const frameRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;

    let removeClickListener: (() => void) | undefined;
    const attachTimer = window.setInterval(attachSourceNavigation, 250);

    function attachSourceNavigation() {
      if (!frame) return;
      const document = frame.contentDocument;
      if (!document) return;
      removeClickListener?.();

      for (const link of Array.from(document.querySelectorAll('a'))) {
        const label = link.textContent?.replace(/\s+/g, ' ').trim() ?? '';
        if (!/^(ENTER HERE|OPEN THE TRAIL)/i.test(label)) continue;
        link.setAttribute('href', '/login');
        link.setAttribute('target', '_top');
      }

      const onClick = (event: MouseEvent) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const button = target.closest('button, a');
        const label = button?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
        if (!/^(ENTER HERE|OPEN THE TRAIL)/i.test(label)) return;
        event.preventDefault();
        event.stopPropagation();
        router.push('/login');
      };

      document.addEventListener('click', onClick, true);
      removeClickListener = () => document.removeEventListener('click', onClick, true);
    }

    frame.addEventListener('load', attachSourceNavigation);
    return () => {
      frame.removeEventListener('load', attachSourceNavigation);
      removeClickListener?.();
      window.clearInterval(attachTimer);
    };
  }, [router]);

  return (
    <section className={styles.landing} aria-label="野性力量落地页">
      <iframe
        ref={frameRef}
        className={styles.sourceFrame}
        src={SOURCE_LANDING_URL}
        title="野性力量原始落地页"
      />
      <Button
        type="button"
        variant="ghost"
        className={styles.sourceA11yOpen}
        aria-label="OPEN"
        onClick={() => router.push('/login')}
      >
        OPEN
      </Button>
      <span className={styles.sourceA11yBrand}>WILD FORCE</span>
      <h1 className={styles.sourceA11yTitle}>AWAKEN THE FORCE WITHIN</h1>
    </section>
  );
}
