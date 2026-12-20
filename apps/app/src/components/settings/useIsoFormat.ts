"use client";
// An ISO day (YYYY-MM-DD) as a short date in the reader's language, for the calendar settings.
import { useLocale } from "@/i18n/client";
import { INTL_LOCALE } from "@/i18n";

export function useIsoFormat(withYear: boolean) {
  const locale = useLocale();
  const f = new Intl.DateTimeFormat(INTL_LOCALE[locale], { weekday: "short", day: "numeric", month: "short", year: withYear ? "numeric" : undefined, timeZone: "UTC" });
  return (iso: string) => f.format(new Date(`${iso}T00:00:00Z`));
}
