"use client";
// What the AI found, on the AI side of the dashboard's idea card (OverviewAi) while no score is open: the summary, its
// numbers, the advice and why, the timeline, questions worth adding, similar ideas and the pattern.
import { useT } from "@/i18n/client";
import type { IdeaBrief } from "@/features/ideas/brief";
import s from "./Overview.module.css";
import { Cites } from "./Cites";

export function AiFound({ brief }: { brief: IdeaBrief }) {
  const t = useT();
  const rec = brief.actions.find((a) => a.key === brief.rec);
  return (
    <>
      <div className={s.div10}>
        <svg width="16" height="16" viewBox="0 0 24 24"><path d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z" fill="var(--nh-brand)" /></svg>
        <span className={s.span7}>{t("team.ideaAiFound")}</span>
      </div>
      <div className={s.div62}>
        <p className={s.note}>{brief.summary}<Cites ns={brief.cites.summary} /></p>
        {brief.lead && <p className={s.p}>{brief.lead}<Cites ns={brief.cites.lead} /></p>}
      </div>
      {brief.bars && (
        <div className={s.div58}>
          <span className={s.dept}>{brief.bars.title}</span>
          {brief.bars.rows.map((r) => (
            <div key={r.label} className={s.div63}>
              <span className={s.label7}>{r.label}</span>
              <div className={s.div60}><div className={s.div61} style={{ width: r.pct + "%" }} /></div>
              <span className={s.d}>{r.display}</span>
            </div>
          ))}
          <span className={s.note2}>{brief.bars.note}<Cites ns={brief.cites.bars} dark /></span>
        </div>
      )}
      {brief.after && <p className={s.p}>{brief.after}<Cites ns={brief.cites.after} /></p>}
      <div className={s.kv}>
        {rec && <><span className={s.label4}>{t("team.ideaAdvice")}</span><span className={s.advice}>{rec.label}</span></>}
        <span className={s.label4}>{t("team.ideaWhy")}</span><span className={s.text}>{brief.recText}<Cites ns={brief.cites.rec} dark /></span>
        {brief.next && <><span className={s.label4}>{t("team.ideaNextStep")}</span><span className={s.text}>{brief.next}</span></>}
        {brief.by && <><span className={s.label4}>{t("team.ideaAnswerBy")}</span><span className={s.text}>{brief.by}</span></>}
      </div>
      {brief.timeline && (
        <div className={s.sec}>
          <span className={s.dept}>{brief.timeline.title}</span>
          <div className={s.div65}>
            {brief.timeline.steps.map((tl, k) => (
              <div key={k} className={s.div66}><div className={s.div67} data-now={tl.now ? "true" : undefined} /><span className={s.stage}>{tl.when}</span><span className={s.what}>{tl.what}</span></div>
            ))}
          </div>
        </div>
      )}
      {brief.questions.length > 0 && (
        <div className={s.sec}>
          <span className={s.dept}>{t("team.ideaWorthAdding")}</span>
          <ol className={s.list}>
            {brief.questions.map((q, k) => <li key={k} className={s.li}><span className={s.liNum}>{k + 1}</span><span className={`${s.liMain} ${s.liText}`}>{q}</span></li>)}
          </ol>
        </div>
      )}
      {brief.similar.length > 0 && (
        <div className={s.sec}>
          <span className={s.dept}>{t("team.ideaSimilar")}</span>
          <ul className={s.list}>
            {brief.similar.map((m) => (
              <li key={m.title} className={s.li}>
                <span className={s.liMain}><span className={s.liTitle}>{m.title}</span><span className={s.liSub}>{m.where}</span></span>
                <span className={s.liEnd}><span className={s.liStatus}>{m.status}</span>{m.match != null && <span>{t("team.ideaMatch", { pct: m.match })}</span>}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className={s.kv}>
        <span className={s.label4}>{t("team.ideaPattern")}</span><span className={s.text}>{brief.pattern}<Cites ns={brief.cites.pattern} dark /></span>
        {brief.categories.length > 0 && <><span className={s.label4}>{t("team.ideaCategorised")}</span><span className={s.text}>{brief.categories.join(" · ")}</span></>}
      </div>
    </>
  );
}
