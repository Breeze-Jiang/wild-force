'use client';

import { useEffect, useRef, useState } from 'react';
import styles from './portal-shell.module.css';
import type { WolfRendererState } from './wolf-renderer';
import { createWolfRenderer, selectWolfMode } from './wolf-renderer';

export function WolfStage() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<WolfRendererState>('loading');

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    const mobile = window.matchMedia('(max-width: 760px)').matches;
    if (reducedMotion || mobile) {
      return;
    }

    const gl = canvas.getContext('webgl', {
      alpha: true,
      antialias: true,
    });
    if (
      selectWolfMode({
        reducedMotion,
        mobile,
        webgl: Boolean(gl),
      }) === 'static' ||
      !gl
    ) {
      return;
    }

    let renderer: ReturnType<typeof createWolfRenderer>;
    let mounted = true;
    try {
      renderer = createWolfRenderer({
        canvas,
        gl,
        imageUrl: '/brand/wolf-desktop.png',
        depthUrl: '/brand/wolf-depth-desktop.png',
        onState: (nextState) => {
          if (mounted) setState(nextState);
        },
      });
    } catch {
      return;
    }

    function onPointer(event: PointerEvent) {
      renderer.setPointer(
        (event.clientX / window.innerWidth) * 2 - 1,
        (event.clientY / window.innerHeight) * -2 + 1,
      );
    }

    function onVisibility() {
      renderer.setVisible(document.visibilityState === 'visible');
    }

    window.addEventListener('pointermove', onPointer, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      mounted = false;
      window.removeEventListener('pointermove', onPointer);
      document.removeEventListener('visibilitychange', onVisibility);
      renderer.destroy();
    };
  }, []);

  const active = state === 'active';
  return (
    <figure
      className={styles.wolfStage}
      data-wolf-state={active ? 'active' : 'static'}
    >
      <div className={styles.stageLabel}>
        <span>THE GUARDIAN</span>
        <span>{active ? 'DEPTH ONLINE' : 'STATIC READY'}</span>
      </div>
      <picture className={styles.wolfPicture}>
        <source media="(max-width: 760px)" srcSet="/brand/wolf-mobile.jpg" />
        <img
          src="/brand/wolf-desktop.png"
          width={2048}
          height={1200}
          alt="佩戴熔岩橙色扫描镜的黑色狼头"
          decoding="async"
        />
      </picture>
      <canvas
        ref={canvasRef}
        className={styles.wolfCanvas}
        data-wolf-canvas
        aria-hidden="true"
      />
      <figcaption>
        <span>{active ? 'MOVE TO READ DEPTH' : 'STATIC FIRST'}</span>
        <span>WOLF / 01</span>
      </figcaption>
    </figure>
  );
}
