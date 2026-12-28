"use client";
// The five scores on the AI side of the dashboard's idea card (OverviewAi): dials that open into their reasoning, or on
// a phone a row of rings - a tap opens the reasoning in a sheet.
import { useT } from "@/i18n/client";
import type { IdeaBrief } from "@/features/ideas/brief";
import s from "./Overview.module.css";

type Props = { scores: IdeaBrief["scores"]; phone: boolean; openScore: number | null; setOpenScore: (i: number | null) => void; onOpenScore?: (i: number) => void };

export function ScoreDials({ scores, phone, openScore, setOpenScore, onOpenScore }: Props) {
  const t = useT();
  return phone ? (
    <div className={s.rings} role="group" aria-label={t("team.ideaScores")}>
      {scores.map((sc, i) => (
        <button key={sc.label} type="button" className={s.ringBtn} onClick={() => onOpenScore?.(i)} aria-label={t("team.ideaRingAria", { label: sc.label, value: sc.value })}>
          <span className={s.ringWrap}>
            <svg viewBox="0 0 72 72" width="52" height="52" className={s.ring} aria-hidden="true">
              <circle cx="36" cy="36" r="30" fill="none" stroke="#e3eaf7" strokeWidth="10" strokeLinecap="round" strokeDasharray="141.4 188.5" />
              <circle className={s.circle} cx="36" cy="36" r="30" fill="none" stroke="var(--nh-brand)" strokeWidth="10" strokeLinecap="round" strokeDasharray={((sc.value / 100) * 141.4).toFixed(1) + " 188.5"} />
            </svg>
            <span className={s.ringNum}>{sc.value}</span>
          </span>
          <span className={s.ringLabel}>{sc.label}</span>
        </button>
      ))}
      <span className={s.phoneHint}>{t("team.ideaTapScore")}</span>
    </div>
  ) : (
    <div className={s.scoreLayer}>
      <div className={s.scoreFrame}>
        <div className={s.scoreGrid}>
          {scores.map((sc, i) => {
            const on = openScore === i;
            return (
              <div key={sc.label} className={s.scoreTile} data-open={on ? "true" : undefined} style={{ animationDelay: i * 70 + "ms" }}>
                <span className={s.scoreLabel}>{sc.label}</span>
                <div className={s.dialBox}>
                  <svg className={s.dialRing} viewBox="0 0 72 72">
                    <circle cx="36" cy="36" r="30" fill="none" stroke="#e3eaf7" strokeWidth="10" strokeLinecap="round" strokeDasharray="141.4 188.5" />
                    <circle className={s.circle} cx="36" cy="36" r="30" fill="none" stroke="var(--nh-brand)" strokeWidth="10" strokeLinecap="round" strokeDasharray={((sc.value / 100) * 141.4).toFixed(1) + " 188.5"} style={{ animationDelay: i * 70 + "ms" }} />
                  </svg>
                  <div className={s.dialNumber}>
                    <span className={s.scoreValue} data-long={sc.value >= 100}>{sc.value}</span>
                    <span className={s.outOf}>/ 100</span>
                  </div>
                  <button type="button" className={s.toggle} onClick={() => setOpenScore(on ? null : i)} title={t("team.ideaShowReasoning")} aria-label={on ? t("team.ideaHideReasoningFor", { label: sc.label }) : t("team.ideaShowReasoningFor", { label: sc.label })} aria-expanded={on}>
                    <svg className={s.dialArrow} viewBox="0 0 24 24">
                      <path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                </div>
                {on && <><div className={s.tileBridge} />
                  {i > 0 && <div className={s.bridgeLeft} />}
                  {i < scores.length - 1 && <div className={s.bridgeRight} />}
                </>}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
