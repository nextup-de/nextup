"use client";
// What the AI found, on the AI side of the dashboard's idea card (OverviewAi) while no score is open: the summary, its
// numbers, the advice and why, the timeline, questions worth adding, similar ideas and the pattern.
import { useT } from "@/i18n/client";
import type { IdeaBrief } from "@/features/ideas/brief";
import s from "./Overview.module.css";
import { BriefQuestions } from "../shared/BriefQuestions";
import { BriefSimilar } from "../shared/BriefSimilar";
import type { BriefListStyles } from "../shared/briefListStyles";
import { Cites } from "./Cites";

const LIST: BriefListStyles = {
  section: s.sec, label: s.dept, list: s.list, row: s.li, num: s.liNum, main: s.liMain, text: s.liText, title: s.liTitle, sub: s.liSub, end: s.liEnd, status: s.liStatus,
};

export function AiFound({ brief }: { brief: IdeaBrief }) {
  const t = useT();
  const rec = brief.actions.find((a) => a.key === brief.rec);
  return (
    <>
      <div className={s.markRow}>
        <svg width="16" height="16" viewBox="0 0 24 24"><path d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z" fill="var(--nh-brand)" /></svg>
        <span className={s.foundTitle}>{t("team.ideaAiFound")}</span>
      </div>
      <div className={s.aiFound}>
        <p className={s.note}>{brief.summary}<Cites ns={brief.cites.summary} /></p>
        {brief.lead && <p className={s.p}>{brief.lead}<Cites ns={brief.cites.lead} /></p>}
      </div>
      {brief.bars && (
        <div className={s.barsBox}>
          <span className={s.dept}>{brief.bars.title}</span>
          {brief.bars.rows.map((r) => (
            <div key={r.label} className={s.foundBarRow}>
              <span className={s.barLabel}>{r.label}</span>
              <div className={s.barTrack}><div className={s.barFill} style={{ width: r.pct + "%" }} /></div>
              <span className={s.d}>{r.display}</span>
            </div>
          ))}
          <span className={s.barsNote}>{brief.bars.note}<Cites ns={brief.cites.bars} dark /></span>
        </div>
      )}
      {brief.after && <p className={s.p}>{brief.after}<Cites ns={brief.cites.after} /></p>}
      <div className={s.kv}>
        {rec && <><span className={s.factLabel}>{t("team.ideaAdvice")}</span><span className={s.advice}>{rec.label}</span></>}
        <span className={s.factLabel}>{t("team.ideaWhy")}</span><span className={s.text}>{brief.recText}<Cites ns={brief.cites.rec} dark /></span>
        {brief.next && <><span className={s.factLabel}>{t("team.ideaNextStep")}</span><span className={s.text}>{brief.next}</span></>}
        {brief.by && <><span className={s.factLabel}>{t("team.ideaAnswerBy")}</span><span className={s.text}>{brief.by}</span></>}
      </div>
      {brief.timeline && (
        <div className={s.sec}>
          <span className={s.dept}>{brief.timeline.title}</span>
          <div className={s.timeline}>
            {brief.timeline.steps.map((tl, k) => (
              <div key={k} className={s.timelineStep}><div className={s.timelineBar} data-now={tl.now ? "true" : undefined} /><span className={s.stage}>{tl.when}</span><span className={s.what}>{tl.what}</span></div>
            ))}
          </div>
        </div>
      )}
      <BriefQuestions title={t("team.ideaWorthAdding")} questions={brief.questions} c={LIST} />
      <BriefSimilar title={t("team.ideaSimilar")} ideas={brief.similar} matchText={(pct) => t("team.ideaMatch", { pct })} c={LIST} />
      <div className={s.kv}>
        <span className={s.factLabel}>{t("team.ideaPattern")}</span><span className={s.text}>{brief.pattern}<Cites ns={brief.cites.pattern} dark /></span>
        {brief.categories.length > 0 && <>
          <span className={s.factLabel}>{t("team.ideaCategorised")}</span><span className={s.text}>{brief.categories.join(" · ")}</span>
        </>}
      </div>
    </>
  );
}
