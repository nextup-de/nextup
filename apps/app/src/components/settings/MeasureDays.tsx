"use client";
// The rules form's measure days.
import { useState } from "react";
import { useT } from "@/i18n/client";
import s from "./settings.module.css";

/** The measure days as chips; the form still sends them comma-separated. */
export function MeasureDays({ initial, unit }: { initial: number[]; unit: string }) {
  const t = useT();
  const [days, setDays] = useState(initial);
  const [draft, setDraft] = useState<string | null>(null);
  const add = () => {
    const n = Number(draft);
    if (Number.isInteger(n) && n > 0 && !days.includes(n)) setDays([...days, n].sort((a, b) => a - b));
    setDraft(null);
  };
  return (
    <div className={s.inline}>
      <input type="hidden" name="measureDays" value={days.join(", ")} data-testid="settings-rules-measure-days" />
      {days.map((d) => (
        <span key={d} className={s.chip}>
          {d}
          <button type="button" className={s.chipX} aria-label={t("settingsCompany.removeItem", { name: String(d) })} onClick={() => setDays(days.filter((x) => x !== d))}>×</button>
        </span>
      ))}
      {draft === null ? (
        <button type="button" className={s.dashed} aria-label={t("settingsCompany.addMeasureDay")} onClick={() => setDraft("")}>+</button>
      ) : (
        <input className={s.input} data-size="num" type="number" inputMode="numeric" autoFocus value={draft} aria-label={t("settingsCompany.addMeasureDay")}
          onChange={(e) => setDraft(e.target.value)} onBlur={add}
          onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); add(); }
            if (e.key === "Escape") setDraft(null);
          }} />
      )}
      <span className={s.unit}>{unit}</span>
    </div>
  );
}
