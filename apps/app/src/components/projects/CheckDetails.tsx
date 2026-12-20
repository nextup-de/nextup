"use client";
// The details of a number that stands, behind one fold: who typed it, by when a second person confirms it, the impact,
// what was sent back before, and "Send it back" for who may question it.
import { useDemo } from "@/components/dashboard/DemoProvider";
import { Fold } from "@/components/ui/elements";
import { CONFIRM_DAYS } from "@/features/projects/confirm";
import type { CheckDue, Measure } from "@/features/projects/types";
import { fmtNumber, impactLines, measureSourceLine } from "@/features/projects/views";
import { useLocale, useT } from "@/i18n/client";
import type { MeasureFlags } from "@/features/projects/measure-view";
import { QUESTION_WHY_MAX } from "@/features/projects/result";
import type { MeasureCheckState } from "./useMeasureCheck";
import styles from "./Projects.module.css";

export function CheckDetails({ c, m, flags, mc }: { c: CheckDue; m: Measure; flags: MeasureFlags | undefined; mc: MeasureCheckState }) {
  const { S, f, serverMode } = useDemo();
  const t = useT();
  const locale = useLocale();
  const { sendingBack, setSendingBack, backWhy, setBackWhy, unit, label, sendBack } = mc;
  return (
    // Who typed it, its deadline, the impact, the history and "Send it back" wait behind one fold (DESIGN_RULES §9).
    <Fold summary={t("projects.checkDetails")} name={"measure-details-" + c.check}>
      <span className={styles.muted} data-testid={"measure-source-" + c.check}>
        {m.sourceInfo.kind === "typed" && !m.confirmed
          ? t("projects.srcTypedBy", { role: label(m.byUserId, m.by) })
          : measureSourceLine(m, { by: label(m.byUserId, m.by), confirmedBy: label(m.confirmedByUserId, ""), day: f }, t)}
      </span>
      {/* A second person has CONFIRM_DAYS working days (decision Q6.15); a number from a system needs nobody. */}
      {!m.confirmed && serverMode && m.sourceKind !== "system" && (
        <span className={styles.muted} data-testid={"measure-deadline-" + c.check}>
          {S.day > m.day + CONFIRM_DAYS ? t("projects.verdictWaitingLate", { day: f(m.day + CONFIRM_DAYS) }) : t("projects.verdictWaiting", { day: f(m.day + CONFIRM_DAYS) })}
        </span>
      )}
      {impactLines(m.impact, locale).map((line) => <span key={line} className={styles.muted}>{line}</span>)}
      {/* impactLines (features/projects/views.ts, a rights file) lists four figures; the hours are drawn here. */}
      {m.impact?.hoursPerYear !== undefined && <span className={styles.muted}>{t("projects.impactHours", { value: fmtNumber(m.impact.hoursPerYear, locale) })}</span>}
      {m.questions.map((q, i) => <span key={i} className={styles.muted}>{t("projectResult.measureSentBack", { date: f(q.day), why: q.why })}</span>)}
      {m.reentered && m.previous.length > 0 && (
        <span className={styles.muted} data-testid={"measure-reentered-" + c.check}>
          {t("projectResult.measureReentered", { date: f(m.day), value: fmtNumber(m.previous[m.previous.length - 1].value, locale) + unit })}
        </span>
      )}
      {m.managerOnly && !m.confirmed && <span className={styles.muted} data-testid={"measure-manageronly-" + c.check}>{t("projectResult.measureManagerOnly")}</span>}
      {flags?.canQuestion && !m.confirmed && (
        sendingBack ? (
          <form className={styles.actionRow} aria-label={t("projectResult.measureSendBack")} onSubmit={(e) => { e.preventDefault(); sendBack(m); }}>
            <label className="nh-field">
              <span className="nh-label">{t("projectResult.measureSendBackWhy")}</span>
              <input className={`nh-input ${styles.input}`} value={backWhy} maxLength={QUESTION_WHY_MAX} onChange={(e) => setBackWhy(e.target.value)} autoFocus />
            </label>
            <button type="submit" className="nh-btn nh-btn-ghost nh-btn-sm" disabled={!backWhy.trim()}>{t("projectResult.measureSendBack")}</button>
            <button type="button" className={styles.quiet} onClick={() => { setSendingBack(false); setBackWhy(""); }}>{t("common.cancel")}</button>
          </form>
        ) : (
          <span><button type="button" className={styles.quiet} data-testid={"measure-sendback-" + c.check} onClick={() => setSendingBack(true)}>{t("projectResult.measureSendBack")}</button></span>
        )
      )}
    </Fold>
  );
}
