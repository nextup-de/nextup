// The opened item's two small marks (IdeaDetail): the AI sparkle and the chevron.
import styles from "./IdeaDetail.module.css";

export function Sparkle({ size = 11 }: { size?: number }) {
  return <svg className={styles.sparkle} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z" fill="currentColor" /></svg>;
}
export function Chevron({ back = false }: { back?: boolean }) {
  return <svg width="8" height="12" viewBox="0 0 8 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={back ? "M6 1L1 6l5 5" : "M2 1l5 5-5 5"} /></svg>;
}
