"use client";
// Activity in the card style of the redesign: what was said and what happened, newest first, under day headers.
import { useWorkspace } from "@/components/workspace/contexts";
import { PersonFace } from "@/components/ui/elements";
import type { ReducedProject } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import { useActivity, type FeedItem } from "../../useActivity";
import styles from "./Team.module.css";

export function Activity({ p }: { p: ReducedProject }) {
  const { f } = useWorkspace();
  const t = useT();
  const { shown, summary, moreLabel, toggleMore, text, setText, submit } = useActivity(p);
  const days = shown.reduce<{ day: number; items: FeedItem[] }[]>((acc, x) => {
    const last = acc[acc.length - 1];
    if (last && last.day === x.day) last.items.push(x); else acc.push({ day: x.day, items: [x] });
    return acc;
  }, []);

  return (
    <section className={styles.card} aria-labelledby={"activity-" + p.id}>
      <div className={styles.head}>
        {/* Its section (or the page) carries the name: kept for screen readers only (DESIGN_RULES §9). */}
        <h2 id={"activity-" + p.id} className="nh-sr">{t("projects.activityTitle")}</h2>
        <span className={styles.muted}>{summary}</span>
      </div>
      <form className={styles.form} onSubmit={submit}>
        <textarea className={`nh-input nh-textarea ${styles.field}`} value={text} onChange={(e) => setText(e.target.value)} placeholder={t("projects.commentPlaceholder")} aria-label={t("projects.comment")} maxLength={2000} />
        {text.trim() && <button type="submit" className="nh-btn nh-btn-primary nh-btn-sm">{t("projects.comment")}</button>}
      </form>
      {days.map((d) => (
        <div key={d.day}>
          <h3 className={styles.day}>{f(d.day)}</h3>
          <ol className={styles.rows}>
            {d.items.map((x) => (
              <li key={x.id} className={`${styles.row} ${styles.comment}`}>
                {x.kind === "comment" ? (
                  <>
                    <PersonFace name={x.by} size="sm" />
                    <span className={styles.commentBody}><span className={styles.by}>{x.by}</span><span>{x.text}</span></span>
                  </>
                ) : <span className={styles.event}><strong>{x.by}</strong> {x.text}</span>}
              </li>
            ))}
          </ol>
        </div>
      ))}
      {moreLabel && <button type="button" className={styles.link} onClick={toggleMore}>{moreLabel}</button>}
    </section>
  );
}
