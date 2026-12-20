"use client";
// The pilot report (PIL D11): one week's tiles, the other numbers, week by week, by unit, and the baseline line.
// Props in, JSX out: the page loads the numbers. Units stay in tree order and nothing here sorts or ranks (D3).
// The header, the selected week, the tables and the baseline card are the Pilot* files next to this one.
import Link from "next/link";
import { Banner } from "@/components/ui/elements";
import type { PilotMetric, ZiRow } from "@/features/metrics/types";
import { useFormat, useT } from "@/i18n/client";
import { PilotBaselineCard } from "./PilotBaselineCard";
import { PilotHead } from "./PilotHead";
import { pilotKey as key } from "./pilotLabels";
import { PilotSelectedWeek } from "./PilotSelectedWeek";
import { PilotUnitsCard } from "./PilotUnitsCard";
import { PilotWeeksCard } from "./PilotWeeksCard";
import styles from "./PilotReport.module.css";

export type WeekRow = {
  monday: string;
  /** ISO week number and the pilot week (1 = the week of the move to pilot). */
  week: number;
  pilotWeek: number;
  from: string;
  to: string;
  running: boolean;
  cases: number | null;
  firstAnswer: number | null;
  onTime: number | null;
  using: number | null;
};

export type SelectedWeek = {
  row: WeekRow;
  prev: string | null;
  next: string | null;
  /** The instant of the numbers, shown for a running week. */
  asOf: string;
  metrics: PilotMetric[];
  units: ZiRow[];
};

export type PilotReportView = {
  slug: string;
  company: string;
  state: "before" | "running" | "paused" | "demo";
  pausedSince: string | null;
  promiseDays: number;
  selected: SelectedWeek | null;
  rows: WeekRow[];
  baseline: { fromDate: string | null; toDate: string | null; source: "counted" | "imported" | "mixed" } | null;
  /** The wait ledger's address, where the baseline is set (Q4). */
  dashboardHref: string;
  goLiveHref: string;
  csvHref: string | null;
  printHref: string | null;
};

export function PilotReport({ view, print = false }: { view: PilotReportView; print?: boolean }) {
  const t = useT();
  const f = useFormat();
  const sel = view.selected;

  return (
    <div className={styles.wrap} data-print={print ? "" : undefined}>
      <PilotHead view={view} print={print} />

      {view.state === "demo" ? <p className={styles.mute}>{t(key("demoLine"))}</p> : null}
      {view.state === "paused" && view.pausedSince ? (
        <Banner tone="quiet">{t(key("paused"), { date: f.date(view.pausedSince, "day"), company: view.company })}</Banner>
      ) : null}

      {view.state === "before" || !sel ? (
        <Banner tone="info" action={print ? undefined : <Link href={view.goLiveHref}>{t(key("goToGoLive"))}</Link>}>
          {t(key("beforePilot"), { company: view.company })}
        </Banner>
      ) : (
        <PilotSelectedWeek view={view} sel={sel} print={print} />
      )}

      {view.rows.length > 0 ? <PilotWeeksCard rows={view.rows} /> : null}

      {sel ? <PilotUnitsCard units={sel.units} /> : null}

      <PilotBaselineCard view={view} print={print} />

      {print ? <p className={styles.foot}>{t(key("printFooter"), { date: f.date(new Date().toISOString(), "day") })}</p> : null}
    </div>
  );
}
