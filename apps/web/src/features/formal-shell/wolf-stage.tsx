import styles from './portal-shell.module.css';

export function WolfStage() {
  return (
    <figure className={styles.wolfStage} data-wolf-state="static">
      <div className={styles.stageLabel}>
        <span>THE GUARDIAN</span>
        <span>STATIC READY</span>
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
      <figcaption>
        <span>STATIC FIRST</span>
        <span>WOLF / 01</span>
      </figcaption>
    </figure>
  );
}
