"use client";
import type { IdeaBrief } from "@/features/ideas/brief";
import styles from "./IdeaDetail.module.css";
import { useT } from "@/i18n/client";
import { Blocks } from "./Blocks";
import { Sources } from "./Sources";

// The five scores, one row each: the number on a bar, the row opens its reasoning and sources.
export function ScoreRows({ scores, srcId }: { scores: IdeaBrief["scores"]; srcId: string }) {
  const t = useT();
  return (
    <ul className={styles.scoreList} aria-label={t("leader.scores")}>
      {scores.map((s, i) => (
        <li key={s.label}>
          <details className={styles.scoreRow}>
            <summary className={styles.scoreSum} aria-label={t("leader.scoreAria", { label: s.label, value: s.value })}>
              <span className={styles.panelFg}>{s.label}</span>
              <span className={styles.track}><span className={styles.fill} style={{ width: s.value + "%" }} /></span>
              <span className={`${styles.panelFg} ${styles.barVal}`}>{s.value}</span>
            </summary>
            <div className={styles.scoreBody}>
              <p className={styles.para}>{s.note}</p>
              <Blocks blocks={s.blocks} srcId={srcId + "-" + i} />
              <Sources id={srcId + "-" + i} list={s.sources} />
            </div>
          </details>
        </li>
      ))}
    </ul>
  );
}
