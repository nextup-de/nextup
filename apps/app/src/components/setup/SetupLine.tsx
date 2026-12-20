"use client";
import type { MessageKey } from "@/i18n";
import { formatDate } from "@/i18n/format";
import { useLocale, useT } from "@/i18n/client";
import type { PhaseLine } from "@/features/settings/setup-phases";
import { SetupDecline } from "./SetupDecline";
import s from "./SetupOverview.module.css";

/** One line of a phase: what it waits for or what is done, with "We do not use this" where it applies. */
export function SetupLine({ line, slug }: { line: PhaseLine; slug: string | null }) {
  const t = useT();
  const locale = useLocale();
  const v: Record<string, string | number> = { ...line.values };
  if (typeof v.time === "string") v.time = formatDate(locale, v.time, "dateTime");
  if (typeof v.date === "string") v.date = formatDate(locale, v.date, "day");
  if (typeof v.stepKey === "string") v.step = t(v.stepKey as MessageKey);
  if (typeof v.systemKey === "string") v.system = t(v.systemKey as MessageKey);
  return (
    <li className={s.line} data-status={line.status} data-testid={`setup-line-${line.key}`} data-declined={line.decline?.declined ? "" : undefined}>
      {t(line.line, v)}
      {line.decline && slug ? <SetupDecline slug={slug} decline={line.decline} /> : null}
    </li>
  );
}
