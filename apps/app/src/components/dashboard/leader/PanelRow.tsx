import styles from "./IdeaDetail.module.css";

export function PanelRow({ k, children }: { k: string; children: React.ReactNode }) {
  return <><dt className={styles.panelSub}>{k}</dt><dd className={styles.panelFg}>{children}</dd></>;
}
