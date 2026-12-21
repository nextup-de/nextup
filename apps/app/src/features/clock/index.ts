// The company clock's types and the working calendar spec (docs/plans CLK, D6/D8). Pure: no date
// arithmetic yet (CLK-A1), no database. A company without a CompanyCalendar row has DEFAULT_CALENDAR.
// The types live in the import-free ./types.ts, which lib/db reads directly.
import { asObjectLike } from "@/lib/utils/guards";
import { DEFAULT_CALENDAR, REGIONS, type CalendarSpec, type Region } from "./types";

export { DEFAULT_CALENDAR, DEMO_CLOCK, REGIONS, type CalendarSpec, type ClockSpec, type Region } from "./types";

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function isIsoDate(v: unknown): v is string {
  if (typeof v !== "string") return false;
  const m = ISO_DATE.exec(v);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
}

function isoDates(v: unknown): string[] {
  return Array.isArray(v) ? [...new Set(v.filter(isIsoDate))].sort() : [];
}

/** Checks a stored row (or anything) and falls back per field. Never throws. */
export function calendarSpec(row: unknown): CalendarSpec {
  const r = asObjectLike(row);
  const region = (REGIONS as readonly unknown[]).includes(r.region) ? (r.region as Region) : DEFAULT_CALENDAR.region;
  const days = Array.isArray(r.workdays)
    ? [...new Set(r.workdays.filter((d): d is number => Number.isInteger(d) && d >= 1 && d <= 7))].sort((a, b) => a - b)
    : [];
  return {
    region,
    workdays: days.length > 0 ? days : [...DEFAULT_CALENDAR.workdays],
    extraHolidays: isoDates(r.extraHolidays),
    extraWorkdays: isoDates(r.extraWorkdays),
  };
}
