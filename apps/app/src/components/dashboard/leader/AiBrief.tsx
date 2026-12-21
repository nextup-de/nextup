"use client";
import type { IdeaBrief } from "@/features/ideas/brief";
import styles from "./IdeaDetail.module.css";
import { avatarTone } from "@/lib/avatar";
import { useT } from "@/i18n/client";
import { faceInitials } from "@/lib/utils/format";
import { Bar } from "./Bar";
import { Cites } from "./Cites";
import { PanelRow } from "./PanelRow";
import { Sources } from "./Sources";

// What the AI found, in a fixed order: the finding and its numbers (and `children`: the scores), the timeline, then
// what to follow up on (questions, similar ideas, reviewers), the pattern, and the sources folded.
// Every list is the same grouped list; sections are set apart by space, not lines.
export function AiBrief({ brief, srcId, children }: { brief: IdeaBrief; srcId: string; children?: React.ReactNode }) {
  const t = useT();
  const questions = brief.lead ? brief.questions.slice(0, 2) : brief.questions;
  return (
    <div className={styles.found}>
      <div className={styles.foundBody}>
        <p className={styles.leadPara}>{brief.summary}<Cites ns={brief.cites.summary} to={srcId} /></p>
        {brief.lead && <p className={styles.para}>{brief.lead}<Cites ns={brief.cites.lead} to={srcId} /></p>}
      </div>
      {children}
      {brief.bars && (
        <div className={`${styles.panel} ${styles.bars}`}>
          <span className={styles.panelSub}>{brief.bars.title}</span>
          {brief.bars.rows.map((r) => <Bar key={r.label} label={r.label} pct={r.pct} display={r.display} />)}
          <span className={`${styles.panelSub} ${styles.barNote}`}>{brief.bars.note}<Cites ns={brief.cites.bars} to={srcId} /></span>
        </div>
      )}
      {brief.after && <p className={styles.para}>{brief.after}<Cites ns={brief.cites.after} to={srcId} /></p>}
      {/* The recommended move and why are the advice line above the folds and the filled button in "Your move": not repeated here. */}
      {brief.timeline && (
        <div className={styles.section}>
          <span className={styles.label}>{brief.timeline.title}</span>
          <div className={styles.timeline}>
            {brief.timeline.steps.map((t, i) => (
              <div key={i} className={styles.step}><span className={styles.stepBar} data-now={t.now ? "true" : undefined} /><span className={styles.stepWhen}>{t.when}</span><span className={styles.stepWhat}>{t.what}</span></div>
            ))}
          </div>
        </div>
      )}
      {questions.length > 0 && (
        <div className={styles.section}>
          <span className={styles.label}>{t("leader.worthAsking", { name: brief.author.name })}</span>
          <ol className={styles.group}>
            {questions.map((q, i) => <li key={i} className={styles.gRow}><span className={styles.gNum}>{i + 1}</span><span className={`${styles.gMain} ${styles.gText}`}>{q}</span></li>)}
          </ol>
        </div>
      )}
      {brief.similar.length > 0 && (
        <div className={styles.section}>
          <span className={styles.label}>{t("leader.similarIdeas")}</span>
          <ul className={styles.group}>
            {brief.similar.map((m) => (
              <li key={m.title} className={styles.gRow}>
                <span className={styles.gMain}>
                  <span className={styles.gTitle}>{m.title}</span>
                  <span className={styles.gSub}>{m.where}</span>
                  {m.note && <span className={styles.gSub}>{m.note}<Cites ns={brief.cites.similar} to={srcId} /></span>}
                </span>
                <span className={styles.gEnd}>
                  <span className={styles.status}>{m.status}</span>
                  {m.match != null && <span>{t("leader.matchPct", { pct: m.match })}</span>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {brief.routing.length > 0 && (
        <div className={styles.section}>
          <span className={styles.label}>{t("leader.suggestedReviewers")}</span>
          <ul className={styles.group}>
            {brief.routing.map((r) => (
              <li key={r.name} className={styles.gRow}>
                <span className={styles.chipAvatar} data-avatar={avatarTone(r.name)}>{faceInitials(r.name)}</span>
                <span className={styles.gMain}>
                  <span className={styles.gTitle}>{r.name}<span className={styles.gRole}> · {r.role}</span></span>
                  <span className={styles.gSub}>{r.why}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <dl className={styles.panel}>
        <PanelRow k={t("leader.pattern")}>{brief.pattern}<Cites ns={brief.cites.pattern} to={srcId} /></PanelRow>
        {brief.categories.length > 0 && <PanelRow k={t("leader.categorisedAs")}>{brief.categories.join(" · ")}</PanelRow>}
      </dl>
      <Sources id={srcId} list={brief.sources} />
    </div>
  );
}
