"use client";
// The calendar settings' card of public holidays, one year at a time.
import { useState } from "react";
import { useT } from "@/i18n/client";
import { Card, Foot } from "./SettingsParts";
import { useIsoFormat } from "./useIsoFormat";
import s from "./settings.module.css";

export function CalendarHolidays({ holidays }: { holidays: { year: number; dates: string[] }[] }) {
  const t = useT();
  const fmt = useIsoFormat(false);
  const [year, setYear] = useState(holidays[0]?.year);
  const shown = holidays.find((h) => h.year === year) ?? holidays[0];
  return shown ? (
    <Card title={t("settingsCompany.cardHolidays")} testId={`settings-calendar-holidays-${shown.year}`}
      action={
        <div className={s.seg}>
          {holidays.map((h) => (
            <button key={h.year} type="button" aria-pressed={h.year === shown.year} onClick={() => setYear(h.year)} data-testid={`settings-calendar-year-${h.year}`}>{h.year}</button>
          ))}
        </div>
      }>
      <ul className={s.dateGrid}>
        {shown.dates.map((d) => <li key={d}>{fmt(d)}</li>)}
      </ul>
      <Foot><p className={s.status}>{t("settingsCompany.holidaysFoot")}</p></Foot>
    </Card>
  ) : null;
}
