"use client";
// One measure check as one row: the check, its number or its one date, one chip, and for who may confirm one filled
// button; below it the form to record the number, or the details of the number that stands.
import { useWorkspace } from "@/components/workspace/contexts";
import { Pill } from "@/components/dashboard/shared/primitives";
import type { CheckDue, ReducedProject } from "@/features/projects/types";
import { changeText, movement } from "@/features/projects/views";
import { useLocale, useT } from "@/i18n/client";
import type { MeasureFlags } from "@/features/projects/measure-view";
import { VerdictChip } from "./parts";
import { CheckDetails } from "./CheckDetails";
import { CheckRecord } from "./CheckRecord";
import { useMeasureCheck } from "./useMeasureCheck";
import styles from "./Projects.module.css";

export function MeasureCheck({ p, c, flags, primary }: { p: ReducedProject; c: CheckDue; flags: MeasureFlags | undefined; primary: boolean }) {
  const { f } = useWorkspace();
  const t = useT();
  const locale = useLocale();
  const mc = useMeasureCheck(p, c);
  const { m, stands, lastQuestion, isOpen, mayRecord, date, canConfirm } = mc;

  const checkName = t("projects.checkName", { check: c.check });
  return (
    <div className={styles.check} role="group" aria-label={checkName}>
      {/* One row (Kevin, 16 Nov 2026): the check, its number or its one date, one chip, and for who may confirm one filled button. */}
      <div className={styles.checkHead}>
        <span className={styles.strong}>{checkName}</span>
        {stands ? (
          <>
            <span className={styles.movement}>{movement(p.baseline, stands, locale)}</span>
            {stands.changePct !== null && <span className={styles.change} data-verdict={stands.verdict}>{changeText(stands.changePct, locale)}</span>}
            {stands.confirmed ? <VerdictChip verdict={stands.verdict} /> : <span data-testid={"measure-waiting-" + c.check}><Pill tone="soft">{t("projects.verdictNotConfirmed")}</Pill></span>}
            {canConfirm && (
              <button type="button" className={`nh-btn ${primary ? "nh-btn-primary" : "nh-btn-ghost"} nh-btn-sm ${styles.checkMove}`} data-testid={"measure-confirm-" + c.check} title={t("projects.confirmAsk")} onClick={() => mc.confirm(stands)}>{t("projects.confirmResult")}</button>
            )}
          </>
        ) : (
          <>
            {date && <span className={styles.muted}>{date}</span>}
            {isOpen && c.late && <span className={styles.due} data-late="true">{p.escalated?.what === "measure" ? t("projects.checkLateWith", { name: p.escalated.to }) : t("projects.checkLate")}</span>}
          </>
        )}
      </div>
      {m?.sentBack && (
        <p className={styles.checkLine} data-testid={"measure-sentback-" + c.check}>{t("projectResult.measureSentBack", { date: f(lastQuestion?.day ?? m.day), why: lastQuestion?.why ?? "" })}</p>
      )}
      {mayRecord && <CheckRecord c={c} mc={mc} />}
      {stands && <CheckDetails c={c} m={stands} flags={flags} mc={mc} />}
    </div>
  );
}
