"use client";
import { useState } from "react";
import { useAct, useShell, useWorkspace } from "@/components/workspace/contexts";
import { noCategoryLabel, noCategorySub, type NoCategory } from "@/features/cases/no";
import type { ReducedCase } from "@/features/cases/reducer";
import { dayOfDate, noSheet, type NoProblem } from "@/features/cases/sheets";
import { projectLabel } from "@/features/projects/selectors";
import type { T } from "@/i18n";
import { ReasonHint } from "@/components/agent/ReasonHint";
import { Btn } from "@/components/dashboard/shared/primitives";
import { useT } from "@/i18n/client";
import styles from "./InputSheet.module.css";
import { Frame } from "./Frame";
import { DAY_MS } from "@/lib/utils/time";

/** The first thing missing on the No sheet, as the primary button says it. */
function noPrompt(t: T, problems: readonly NoProblem[], min: number): string {
  const first = problems[0];
  if (first === "category") return t("shell.noPick");
  if (first === "reason" || first === "reasonLong") return t("shell.noWriteReason", { min });
  if (first === "revisit" || first === "revisitUnneeded") return t("shell.noPickDate");
  if (first === "ref") return t("shell.noPickRef");
  if (first === "changeIfMissing") return t("shell.noWriteChangeIf");
  return t("shell.noChangeIfLong");
}

/**
 * The No sheet: a category with its sub-line, the reason with a live counter against the company's fewest characters,
 * what would make it a yes, a date for Not now (needed) and No budget (optional), and the case or project that already covers
 * it. "The wrong desk" is no no: its answer closes the sheet and opens Pass.
 */
export function NoSheet({ c }: { c: ReducedCase }) {
  const { S, f } = useWorkspace();
  const act = useAct();
  const { closeSheet, openSheet, showToast } = useShell();
  const t = useT();
  const [category, setCategory] = useState<NoCategory | null>(null);
  const [reason, setReason] = useState("");
  const [changeIf, setChangeIf] = useState("");
  const [thank, setThank] = useState(false);
  const [date, setDate] = useState("");
  const [ref, setRef] = useState("");
  const [today] = useState(() => new Date());
  // The cases and projects the desk can see: what already covers the idea, never the idea itself.
  const refs = [
    ...S.projects.map((p) => ({ id: p.id, label: t("shell.noRefProject", { label: projectLabel(p), title: p.title }) })),
    ...S.cases.filter((x) => x.id !== c.id).map((x) => ({ id: x.id, label: t("shell.noRefCase", { title: x.title }) })),
  ];
  // A date that is no day for the company (a holiday, a weekend, no date at all) stays NaN: the sheet is not ready.
  const day = date === "" ? null : dayOfDate(date, S.clock, today, S.day) ?? Number.NaN;
  const sheet = noSheet(c, S.rules, S.day, { category, reason, changeIf, revisitDay: day, duplicateOf: ref || null }, refs.map((r) => r.id));
  const min = S.rules.noReasonMin;
  const count = reason.trim().length;
  const confirm = () => {
    const payload = sheet.payload();
    if (!payload || !sheet.picked) return;
    act.no(c.id, thank ? { ...payload, thank: true } : payload);
    closeSheet();
    showToast(t("shell.noDone", { clock: c.clock, category: t(noCategoryLabel(sheet.picked.id)), from: c.from }));
  };
  const tomorrow = new Date(today.getTime() + DAY_MS).toISOString().slice(0, 10);
  const dayBad = date !== "" && (day === null || Number.isNaN(day) || sheet.problems.includes("revisit"));
  return (
    <Frame label={t("shell.noEyebrow")} sub={t("shell.noSub", { from: c.from })}
      actions={<><Btn kind={sheet.ok ? "primary" : "disabled"} onClick={confirm}>{sheet.ok ? t("shell.noSend") : noPrompt(t, sheet.problems, min)}</Btn><Btn fixed onClick={closeSheet}>{t("shell.cancel")}</Btn></>}>
      <div className={styles.leadIn} role="group" aria-label={t("shell.noLeadIn")}>
        <div className={styles.textLabel}>{t("shell.noLeadIn")}</div>
        <div className={styles.leadInRow}>
          <button type="button" className={styles.leadInBtn} data-on="true" aria-pressed="true">{t("shell.noLeadReal")}</button>
          <button type="button" className={styles.leadInBtn} onClick={() => openSheet("hand", c.id)}>{t("shell.noLeadWrong")}</button>
        </div>
      </div>
      <div className={styles.options}>
        {sheet.categories.filter((x) => !x.hidden).map((x) => (
          <button key={x.id} type="button" className={styles.option} data-on={category === x.id ? "true" : undefined} onClick={() => { setCategory(x.id); if (x.date === "none") setDate(""); }}>
            <div className={styles.optionLabel}>{t(noCategoryLabel(x.id))}</div>
            <div className={styles.optionSub}>{t(noCategorySub(x.id))}</div>
          </button>
        ))}
      </div>
      {sheet.categories.some((x) => x.hidden) && <div className={styles.hint}>{t("shell.noNotNowUsedUp")}</div>}

      <div className={styles.textLabel}>{t("shell.noReasonLabel", { from: c.from })}</div>
      <textarea className={styles.textarea} value={reason} onChange={(e) => setReason(e.target.value)} rows={3} placeholder={t("shell.noReasonPlaceholder")} aria-label={t("shell.noReasonLabel", { from: c.from })} />
      <ReasonHint caseId={c.id} category={category} reason={reason} />
      <div className={styles.counter} data-ok={count >= min ? "true" : undefined} data-testid="no-reason-count">{t("shell.noReasonCount", { count, min })}</div>

      <div className={styles.textLabel}>{t("shell.noChangeIfLabel")}</div>
      <textarea className={styles.textarea} value={changeIf} onChange={(e) => setChangeIf(e.target.value)} rows={2} placeholder={t("shell.noChangeIfPlaceholder")} aria-label={t("shell.noChangeIfLabel")} />

      {sheet.picked && sheet.picked.date !== "none" && (
        <>
          <label className={styles.textLabel} htmlFor="no-revisit">{t(sheet.picked.date === "required" ? "shell.noRevisitRequired" : "shell.noRevisitOptional")}</label>
          <input id="no-revisit" className={styles.field} type="date" min={tomorrow} value={date} onChange={(e) => setDate(e.target.value)} />
          <div className={styles.hint}>{dayBad ? t("shell.noRevisitBad") : t("shell.noRevisitHint", { date: day !== null ? f(day) : "…" })}</div>
        </>
      )}
      {sheet.picked?.needsRef && (
        <>
          <label className={styles.textLabel} htmlFor="no-ref">{t("shell.noRefLabel")}</label>
          <select id="no-ref" className={styles.field} value={ref} onChange={(e) => setRef(e.target.value)}>
            <option value="">{t("shell.noRefPick")}</option>
            {refs.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
          </select>
        </>
      )}
      {/* Paper "KEEP · Inbox idea · reject": the desk may thank the raiser where everyone sees the idea, with its reason (Kevin, 30 Nov 2026). */}
      <label className={styles.check}>
        <input type="checkbox" checked={thank} onChange={(e) => setThank(e.target.checked)} data-testid="no-thank" />
        <span>{t("shell.noThank", { from: c.from })}</span>
      </label>
    </Frame>
  );
}
