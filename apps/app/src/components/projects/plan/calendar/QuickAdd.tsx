"use client";
import { useState } from "react";
import type { StepColumn } from "@/features/projects/types";
import { STEP_COLUMNS } from "@/features/projects/types";
import { columnLabel } from "@/features/projects/views";
import { useLocale, useT } from "@/i18n/client";
import type { projectCalendar } from "@/i18n/messages/projectCalendar";
import styles from "./Calendar.module.css";

type CalKey = keyof typeof projectCalendar.en;
/** The calendar's own texts (projectCalendar.*), as Calendar, its day picker and QuickAdd read them. */
export type Cx = (key: CalKey, params?: Record<string, string>) => string;

export function QuickAdd({ date, day, team, me, c, onAdd, onMore, onCancel }: {
  date: string; day: number; team: { userId: string; name: string }[]; me: string | null; c: Cx;
  onAdd: (input: { day: number; title: string; column: StepColumn; owner: { userId: string; name: string } | null }) => void;
  onMore: (input: { day: number; title: string; column: StepColumn }) => void;
  onCancel: () => void;
}) {
  const t = useT();
  const locale = useLocale();
  const [title, setTitle] = useState("");
  const [owner, setOwner] = useState(team.some((x) => x.userId === me) ? me ?? "" : "");
  const [column, setColumn] = useState<StepColumn>("todo");
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    onAdd({ day, title, column, owner: team.find((x) => x.userId === owner) ?? null });
  };
  return (
    <form
      className={styles.quick} aria-label={c("newStepOn", { date })} onSubmit={submit}
      onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); onCancel(); } }}
    >
      <strong>{c("newStepOn", { date })}</strong>
      <input
        className="nh-input" autoFocus aria-label={t("projectPlan.createLabel")} placeholder={t("projectPlan.quickAddPlaceholder")} maxLength={500}
        value={title} onChange={(e) => setTitle(e.target.value)}
      />
      <select className="nh-input" aria-label={t("projectPlan.fieldOwner")} value={owner} onChange={(e) => setOwner(e.target.value)}>
        <option value="">{t("projectPlan.fieldNoOwner")}</option>
        {team.map((x) => <option key={x.userId} value={x.userId}>{x.name}</option>)}
      </select>
      <select className="nh-input" aria-label={t("projectSteps.column")} value={column} onChange={(e) => setColumn(e.target.value as StepColumn)}>
        {STEP_COLUMNS.filter((col) => col !== "blocked").map((col) => <option key={col} value={col}>{columnLabel(col, locale)}</option>)}
      </select>
      <div className={styles.quickRow}>
        <button type="submit" className="nh-btn nh-btn-primary nh-btn-sm" disabled={!title.trim()}>{t("projectPlan.quickAddSubmit")}</button>
        <button type="button" className={styles.moreFields} onClick={() => onMore({ day, title, column })}>{c("moreFields")}</button>
        <button type="button" className={styles.control} onClick={onCancel}>{t("projectPlan.quickAddCancel")}</button>
      </div>
    </form>
  );
}
