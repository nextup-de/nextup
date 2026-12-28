"use client";
// What the AI found, on the AI side of the dashboard's idea card (OverviewAi) while no score is open: the summary, its
// numbers, the advice and why, the timeline, questions worth adding, similar ideas and the pattern.
import { useT } from "@/i18n/client";
import type { IdeaBrief } from "@/features/ideas/brief";
import s from "./Overview.module.css";
import { BriefQuestions } from "../shared/BriefQuestions";
import { BriefSimilar } from "../shared/BriefSimilar";
import { BriefBars } from "../shared/BriefBars";
import { BriefFacts } from "../shared/BriefFacts";
import { BriefTimeline } from "../shared/BriefTimeline";
import { Cites } from "../shared/Cites";
import { BRIEF } from "./briefStyles";

export function AiFound({ brief }: { brief: IdeaBrief }) {
  const t = useT();
  const cites = (ns: readonly number[], className = BRIEF.cite) => <Cites ns={ns} to="aisrc" className={className} />;
  const rec = brief.actions.find((a) => a.key === brief.rec);
  return (
    <>
      <div className={s.markRow}>
        <svg width="16" height="16" viewBox="0 0 24 24"><path d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z" fill="var(--nh-brand)" /></svg>
        <span className={s.foundTitle}>{t("team.ideaAiFound")}</span>
      </div>
      <div className={s.aiFound}>
        <p className={s.note}>{brief.summary}{cites(brief.cites.summary)}</p>
        {brief.lead && <p className={s.p}>{brief.lead}{cites(brief.cites.lead)}</p>}
      </div>
      {brief.bars && <BriefBars title={<span className={s.dept}>{brief.bars.title}</span>} rows={brief.bars.rows} rowClass={s.foundBarRow} c={BRIEF}
        note={<span className={s.barsNote}>{brief.bars.note}{cites(brief.cites.bars, BRIEF.panelCite)}</span>} />}
      {brief.after && <p className={s.p}>{brief.after}{cites(brief.cites.after)}</p>}
      <BriefFacts c={BRIEF} rows={[
        ...(rec ? [{ k: t("team.ideaAdvice"), v: <span className={s.advice}>{rec.label}</span> }] : []),
        { k: t("team.ideaWhy"), v: <>{brief.recText}{cites(brief.cites.rec, BRIEF.panelCite)}</> },
        ...(brief.next ? [{ k: t("team.ideaNextStep"), v: brief.next }] : []),
        ...(brief.by ? [{ k: t("team.ideaAnswerBy"), v: brief.by }] : []),
      ]} />
      <BriefTimeline timeline={brief.timeline} c={BRIEF} />
      <BriefQuestions title={t("team.ideaWorthAdding")} questions={brief.questions} c={BRIEF} />
      <BriefSimilar title={t("team.ideaSimilar")} ideas={brief.similar} matchText={(pct) => t("team.ideaMatch", { pct })} c={BRIEF} />
      <BriefFacts c={BRIEF} rows={[
        { k: t("team.ideaPattern"), v: <>{brief.pattern}{cites(brief.cites.pattern, BRIEF.panelCite)}</> },
        ...(brief.categories.length > 0 ? [{ k: t("team.ideaCategorised"), v: brief.categories.join(" · ") }] : []),
      ]} />
    </>
  );
}
