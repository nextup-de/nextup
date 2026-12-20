"use client";
// A dial of the raise page's analysis (ScoreStrip.tsx, AnalysisBody.tsx). Props in, JSX out.
import type { Dial } from "@/features/ideas/raise";
import { useT } from "@/i18n/client";
import s from "./Raise.module.css";

// One dial: the ring, its number and the button that opens its reasoning. `quiet` (the chat's strip): a dial
// with nothing on it shows no number and does not open (DESIGN_RULES §2).
export function DialGauge({ x, open, quiet = false, onToggle }: { x: Dial; open: boolean; quiet?: boolean; onToggle: () => void }) {
  const t = useT();
  const shown = !quiet || (x.scored && x.value > 0);
  return (
    <div className={s.dial} data-open={open}>
      <span className={s.dialLabel}>{x.label}</span>
      <div className={s.gauge}>
        <svg viewBox="0 0 72 72" aria-hidden="true">
          <circle cx="36" cy="36" r="30" fill="none" stroke="var(--nh-progress-open)" strokeWidth="10" strokeLinecap="round" strokeDasharray="141.4 188.5" />
          <circle className={s.arc} cx="36" cy="36" r="30" fill="none" stroke="var(--nh-brand)" strokeWidth="10" strokeLinecap="round" strokeDasharray={(141.4 * x.value / 100).toFixed(1) + " 188.5"} />
        </svg>
        {shown && <div className={s.gaugeText}><span className={s.gaugeVal} data-long={x.scored && x.value >= 100}>{x.scored ? x.value : "–"}</span><span className={s.gaugeOf}>/ 100</span></div>}
        {shown && (
          <button type="button" className={s.dialBtn} aria-expanded={open} title={t("ideas.sheetShowReasoning")} aria-label={t("ideas.sheetShowReasoningFor", { label: x.label })} onClick={onToggle}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="var(--nh-on-brand)" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
        )}
      </div>
    </div>
  );
}
