"use client";
// The pilot report card: what the numbers are compared with, or the hint to set a baseline.
import Link from "next/link";
import { Banner, SectionCard } from "@/components/ui/elements";
import { useFormat, useT } from "@/i18n/client";
import type { PilotReportView } from "./PilotReport";
import { pilotKey as key } from "./pilotLabels";

export function PilotBaselineCard({ view, print }: { view: PilotReportView; print: boolean }) {
  const t = useT();
  const f = useFormat();
  return (
    <SectionCard title={t(key("baselineTitle"))} name="baseline">
      {view.baseline ? (
        <p>
          {t(key("baselineCompared"))}: {view.baseline.fromDate && view.baseline.toDate ? `${f.date(view.baseline.fromDate, "dayMonth")} - ${f.date(view.baseline.toDate, "day")}` : ""}
          {print ? null : <> · <Link href={view.dashboardHref}>{t(key("baselineTitle"))} →</Link></>}
        </p>
      ) : (
        <Banner tone="warn" action={print ? undefined : <Link href={view.dashboardHref}>{t(key("baselineTitle"))} →</Link>}>
          {t(key("baselineHint"))}
        </Banner>
      )}
    </SectionCard>
  );
}
