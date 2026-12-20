"use client";
import { type Numbered, tagTone } from "@/features/ideas/brief";
import styles from "./IdeaDetail.module.css";
import { useT } from "@/i18n/client";
import { Chevron } from "./ideaIcons";

// The numbered sources, tucked into one row - a peek at the file types and the count - that opens
// into a compact list; a citation link opens it too (the target sits inside).
export function Sources({ id, list }: { id: string; list: Numbered[] }) {
  const t = useT();
  return (
    <details className={`${styles.section} ${styles.srcFold}`}>
      <summary className={styles.srcSummary}>
        <span className={styles.label}>{t("leader.sources")}</span>
        <span className={styles.srcPeek} aria-hidden="true">{list.slice(0, 5).map((s) => <span key={s.n} className={styles.srcDot} data-tone={tagTone(s.ext)}>{s.ext.slice(0, 1)}</span>)}</span>
        {list.length > 0 && <span className={styles.count}>{list.length}</span>}
        <span className={styles.srcChevron}><Chevron /></span>
      </summary>
      <ol className={styles.srcList} id={id}>
        {list.map((s) => (
          <li key={s.n} className={styles.srcRow}>
            <span className={styles.fileN}>{s.n}</span>
            <span className={styles.srcTag} data-tone={tagTone(s.ext)}>{s.ext}</span>
            <span className={styles.fileText}><span className={styles.fileName}>{s.name}</span><span className={styles.fileMeta}>{s.where}</span></span>
          </li>
        ))}
      </ol>
    </details>
  );
}
