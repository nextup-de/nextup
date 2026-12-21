import styles from "./IdeaDetail.module.css";

export function Bar({ label, pct, display, wide = false }: { label: string; pct: number; display: string; wide?: boolean }) {
  return (
    <div className={styles.barRow} data-wide={wide ? "true" : undefined}>
      <span className={styles.panelFg}>{label}</span>
      <span className={styles.track}><span className={styles.fill} style={{ width: pct + "%" }} /></span>
      <span className={`${styles.panelFg} ${styles.barVal}`}>{display}</span>
    </div>
  );
}
