"use client";
// /settings/calendar: region, working days and the company's own extra holidays and working days,
// with the public holidays and the next days off the page hands in. Adding or removing an extra day
// saves the whole calendar at once. The holidays card and the lists of extra days are the Calendar* files.
import { useActionState, useEffect, useRef, useState } from "react";
import { REGIONS, type CalendarSpec } from "@/features/clock";
import type { DayOff } from "@/features/settings/calendar-view";
import { refusalOf } from "@/server/actions/result";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n";
import { saveCalendarAction, type SettingsFormState } from "@/server/actions/settings/company";
import { CalendarDateList } from "./CalendarDateList";
import { CalendarHolidays } from "./CalendarHolidays";
import { Card, Foot, Row } from "./SettingsParts";
import { useIsoFormat } from "./useIsoFormat";
import s from "./settings.module.css";

const DAYS = [1, 2, 3, 4, 5, 6, 7];

export function CalendarForm({ slug, calendar, holidays, nextOff, demo }: {
  slug: string; calendar: CalendarSpec; holidays: { year: number; dates: string[] }[]; nextOff: DayOff[]; demo?: boolean;
}) {
  const t = useT();
  const fmt = useIsoFormat(false);
  const fmtYear = useIsoFormat(true);
  // A save started by adding or removing an extra day shows a toast; after a removal it offers Undo.
  const [toast, setToast] = useState<{ removed: { list: "off" | "work"; date: string } | null } | null>(null);
  const auto = useRef(false);
  const lastRemoved = useRef<{ list: "off" | "work"; date: string } | null>(null);
  const [state, act, pending] = useActionState<SettingsFormState, FormData>(async (prev, f) => {
    const wasAuto = auto.current;
    auto.current = false;
    const r = await saveCalendarAction(prev, f);
    setToast(r.ok && wasAuto ? { removed: lastRemoved.current } : null);
    return r;
  }, null);
  const bad = refusalOf(state);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(id);
  }, [toast]);
  const err = (f: string) => (bad?.field === f ? t(bad.error) : undefined);
  const [extraOff, setExtraOff] = useState(calendar.extraHolidays);
  const [extraWork, setExtraWork] = useState(calendar.extraWorkdays);
  // A change to the extra days is saved right away; the region and weekdays wait for Save.
  const form = useRef<HTMLFormElement>(null);
  const changed = useRef(false);
  useEffect(() => {
    if (changed.current && !demo) {
      auto.current = true;
      form.current?.requestSubmit();
    }
    changed.current = false;
  }, [extraOff, extraWork, demo]);
  const edit = (list: "off" | "work", before: string[], set: (d: string[]) => void, next: string[]) => {
    changed.current = true;
    lastRemoved.current = next.length < before.length ? { list, date: before.find((d) => !next.includes(d)) ?? "" } : null;
    set(next);
  };
  const undo = () => {
    const r = toast?.removed;
    if (!r) return;
    const [list, set] = r.list === "off" ? [extraOff, setExtraOff] : [extraWork, setExtraWork];
    edit(r.list, list, set, [...list, r.date].sort());
  };

  const formError = bad && !bad.field ? t(bad.error) : undefined;
  const fieldError = err("extraHolidays") ?? err("extraWorkdays");
  const status = formError ?? fieldError ?? (state?.ok ? t("settingsCompany.saved") : demo ? t("settingsCompany.demoData") : undefined);
  const reason: Record<DayOff["reason"], MessageKey> = { weekend: "settingsCompany.offWeekend", holiday: "settingsCompany.offHoliday", extra: "settingsCompany.offExtra" };

  return (
    <form ref={form} action={act} className={s.page} data-testid="settings-calendar-form">
      <input type="hidden" name="slug" value={slug} />
      <Card title={t("settingsCompany.cardWorkdays")}>
        <Row id="region" label={t("settingsCompany.regionLabel")} error={err("region")}>
          <select className={s.input} id="region" name="region" defaultValue={calendar.region} data-testid="settings-calendar-region">
            {REGIONS.map((r) => <option key={r} value={r}>{t(`settingsCompany.region${r}` as MessageKey)}</option>)}
          </select>
        </Row>
        <Row label={t("settingsCompany.workdays")} error={err("workdays")}>
          <div className={s.days} role="group" aria-label={t("settingsCompany.workdays")}>
            {DAYS.map((d) => (
              <label key={d} className={s.day}>
                <input type="checkbox" name="workdays" value={String(d)} defaultChecked={calendar.workdays.includes(d)} data-testid={`settings-calendar-workday-${d}`} />
                <span>{t(`settingsCompany.day${d}` as MessageKey)}</span>
              </label>
            ))}
          </div>
        </Row>
        <Foot status={status} tone={formError || fieldError ? "error" : undefined}
          statusTestId={formError ? "settings-calendar-error" : state?.ok ? "settings-calendar-saved" : undefined}>
          <button className={s.save} type="submit" disabled={pending || demo} data-testid="settings-calendar-save">
            {pending ? t("settingsCompany.saving") : t("settingsCompany.save")}
          </button>
        </Foot>
      </Card>

      <CalendarHolidays holidays={holidays} />

      <CalendarDateList title={t("settingsCompany.cardExtraOff")} addLabel={t("settingsCompany.addDayOff")} name="extraHolidays" dates={extraOff} onChange={(next) => edit("off", extraOff, setExtraOff, next)} tid="extra-holidays" />
      <CalendarDateList title={t("settingsCompany.cardExtraWork")} addLabel={t("settingsCompany.addWorkday")} name="extraWorkdays" dates={extraWork} onChange={(next) => edit("work", extraWork, setExtraWork, next)} tid="extra-workdays" />

      {nextOff.length ? (
        <Card title={t("settingsCompany.cardNextOff")}>
          <dl className={s.well}>
            {nextOff.map((o) => (
              <div key={o.date} className={s.wellRow}>
                <dt>{fmt(o.date)}</dt>
                <dd>{t(reason[o.reason])}</dd>
              </div>
            ))}
          </dl>
        </Card>
      ) : null}
      {toast ? (
        <div className={s.toast} role="status" data-testid="settings-calendar-toast">
          <span>{toast.removed ? t("settingsCompany.savedRemoved", { date: fmtYear(toast.removed.date) }) : t("settingsCompany.saved")}</span>
          {toast.removed ? <button type="button" className={s.toastAction} onClick={undo} disabled={pending} data-testid="settings-calendar-undo">{t("settingsCompany.undo")}</button> : null}
        </div>
      ) : null}
    </form>
  );
}
