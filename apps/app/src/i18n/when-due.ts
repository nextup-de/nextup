// The words for a due day in a mail, shared by the notices of a case and the reminders. Pure.
import { createT, type Locale } from "./index";
import { formatDate } from "./format";

/** When something is due, as a mail says it: the date, or the day number where a company has no calendar (the demo). */
export function whenDue(locale: Locale, day: number, dueDate?: string | null): string {
  return dueDate ? formatDate(locale, dueDate, "day") : createT(locale)("mail.dayNumber", { day });
}
