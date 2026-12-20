"use client";
// The calendar settings' list of extra days off or extra working days.
import { useState } from "react";
import { useT } from "@/i18n/client";
import { Card } from "./SettingsParts";
import { useIsoFormat } from "./useIsoFormat";
import s from "./settings.module.css";

/** One list of extra dates: its rows, a Remove per row, and an inline date field to add one. */
export function CalendarDateList({ title, addLabel, name, dates, onChange, tid }: {
  title: string; addLabel: string; name: string; dates: string[]; onChange: (next: string[]) => void; tid: string;
}) {
  const t = useT();
  const fmt = useIsoFormat(true);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const add = () => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(draft) && !dates.includes(draft)) onChange([...dates, draft].sort());
    setAdding(false);
    setDraft("");
  };
  return (
    <Card title={title} testId={`settings-calendar-${tid}`}
      action={adding ? null : <button type="button" className={s.soft} onClick={() => setAdding(true)} data-testid={`settings-calendar-${tid}-add`}>{addLabel}</button>}>
      <input type="hidden" name={name} value={dates.join("\n")} data-testid={`settings-calendar-${tid}-value`} />
      <ul className={s.lines}>
        {dates.map((d) => (
          <li key={d} className={s.line}>
            {fmt(d)}
            <button type="button" className={s.lineAction} onClick={() => onChange(dates.filter((x) => x !== d))}>{t("settingsCompany.remove")}</button>
          </li>
        ))}
        {adding ? (
          <li className={s.line}>
            <input className={`${s.input} ${s.dateInput}`} type="date" autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} aria-label={addLabel} />
            <span className={s.inline}>
              <button type="button" className={s.lineAction} onClick={() => setAdding(false)}>{t("settingsCompany.cancel")}</button>
              <button type="button" className={s.soft} onClick={add}>{t("settingsCompany.add")}</button>
            </span>
          </li>
        ) : null}
      </ul>
      {dates.length === 0 && !adding ? <p className={s.empty}>{t("settingsCompany.noneYet")}</p> : null}
    </Card>
  );
}
