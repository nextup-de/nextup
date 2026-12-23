"use client";
import { useWorkspace } from "@/components/workspace/contexts";
import { PersonFace } from "@/components/ui/elements";
import type { ReducedProject } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import styles from "./Projects.module.css";
import { useActivity } from "./useActivity";

/** What was said and what happened, in one feed: newest first, with the box to say something on top. */
export function ActivityPanel({ p }: { p: ReducedProject }) {
  const { f } = useWorkspace();
  const t = useT();
  const { shown, summary, moreLabel, toggleMore, text, setText, submit } = useActivity(p);

  return (
    <section className={`${styles.panel} ${styles.activity}`} aria-labelledby={"activity-" + p.id}>
      <div className={styles.panelHead}>
        <h2 id={"activity-" + p.id} className={styles.h2}>{t("projects.activityTitle")}</h2>
        <span className={styles.muted}>{summary}</span>
      </div>
      <form className={styles.form} onSubmit={submit}>
        <textarea className={`nh-input nh-textarea ${styles.textarea}`} value={text} onChange={(e) => setText(e.target.value)} placeholder={t("projects.commentPlaceholder")} aria-label={t("projects.comment")} maxLength={2000} />
        {text.trim() && <span className={styles.actionRow}><button type="submit" className="nh-btn nh-btn-primary nh-btn-sm">{t("projects.comment")}</button></span>}
      </form>
      <ol className={styles.feed}>
        {shown.map((x) => x.kind === "comment" ? (
          <li key={x.id} className={styles.feedComment}>
            <PersonFace name={x.by} size="sm" />
            <span className={styles.feedBody}>
              <span className={styles.commentBy}>{x.by} · {f(x.day)}</span>
              <span>{x.text}</span>
            </span>
          </li>
        ) : (
          <li key={x.id} className={styles.tl}>
            <span className={styles.tlDay}>{f(x.day)}</span>
            <span><span className={styles.strong}>{x.by}</span> {x.text}</span>
          </li>
        ))}
      </ol>
      {moreLabel && <button type="button" className={styles.quietLink} onClick={toggleMore}>{moreLabel}</button>}
    </section>
  );
}
