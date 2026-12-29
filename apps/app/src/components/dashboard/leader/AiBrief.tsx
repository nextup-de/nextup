"use client";
import type { IdeaBrief } from "@/features/ideas/brief";
import styles from "./IdeaDetail.module.css";
import { avatarTone } from "@/lib/avatar";
import { useT } from "@/i18n/client";
import { faceInitials } from "@/lib/utils/format";
import { BriefQuestions } from "../shared/BriefQuestions";
import { BriefSimilar } from "../shared/BriefSimilar";
import { BriefBars } from "../shared/BriefBars";
import { BriefFacts } from "../shared/BriefFacts";
import { BriefTimeline } from "../shared/BriefTimeline";
import { Cites } from "../shared/Cites";
import { BRIEF } from "./briefStyles";
import { Sources } from "./Sources";

// What the AI found, in a fixed order: the finding and its numbers (and `children`: the scores), the timeline, then
// what to follow up on (questions, similar ideas, reviewers), the pattern, and the sources folded.
// Every list is the same grouped list; sections are set apart by space, not lines.
export function AiBrief({ brief, srcId, children }: { brief: IdeaBrief; srcId: string; children?: React.ReactNode }) {
  const t = useT();
  const cites = (ns: readonly number[]) => <Cites ns={ns} to={srcId} className={BRIEF.cite} />;
  const questions = brief.lead ? brief.questions.slice(0, 2) : brief.questions;
  return (
    <div className={styles.found}>
      <div className={styles.foundBody}>
        <p className={styles.leadPara}>{brief.summary}{cites(brief.cites.summary)}</p>
        {brief.lead && <p className={styles.para}>{brief.lead}{cites(brief.cites.lead)}</p>}
      </div>
      {children}
      {brief.bars && <BriefBars title={<span className={styles.panelSub}>{brief.bars.title}</span>} rows={brief.bars.rows} rowClass={styles.barRow} c={BRIEF}
        note={<span className={`${styles.panelSub} ${styles.barNote}`}>{brief.bars.note}{cites(brief.cites.bars)}</span>} />}
      {brief.after && <p className={styles.para}>{brief.after}{cites(brief.cites.after)}</p>}
      {/* The recommended move and why are the advice line above the folds and the filled button in "Your move": not repeated here. */}
      <BriefTimeline timeline={brief.timeline} c={BRIEF} />
      <BriefQuestions title={t("leader.worthAsking", { name: brief.author.name })} questions={questions} c={BRIEF} />
      <BriefSimilar title={t("leader.similarIdeas")} ideas={brief.similar} matchText={(pct) => t("leader.matchPct", { pct })} c={BRIEF}
        note={(m) => m.note && <span className={styles.gSub}>{m.note}{cites(brief.cites.similar)}</span>} />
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
      <BriefFacts c={BRIEF} rows={[
        { k: t("leader.pattern"), v: <>{brief.pattern}{cites(brief.cites.pattern)}</> },
        ...(brief.categories.length > 0 ? [{ k: t("leader.categorisedAs"), v: brief.categories.join(" · ") }] : []),
      ]} />
      <Sources id={srcId} list={brief.sources} />
    </div>
  );
}
