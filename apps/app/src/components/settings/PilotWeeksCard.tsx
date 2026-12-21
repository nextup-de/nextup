"use client";
// The pilot report card: week by week.
import { DataTable, SectionCard, type Column } from "@/components/ui/elements";
import { useFormat, useT } from "@/i18n/client";
import type { WeekRow } from "./PilotReport";
import { pilotKey as key, pilotNum } from "./pilotLabels";
import styles from "./PilotReport.module.css";

export function PilotWeeksCard({ rows }: { rows: WeekRow[] }) {
  const t = useT();
  const f = useFormat();
  const range = (r: { from: string; to: string }) => `${f.date(r.from, "dayMonth")} - ${f.date(r.to, "day")}`;
  const num = (n: number | null, suffix = "") => pilotNum(f, n, suffix);
  const weekColumns: Column<WeekRow>[] = [
    {
      key: "week", header: t(key("colWeek")), width: "minmax(0, 1.6fr)",
      render: (r) => (
        <span>{r.week} · {range(r)}{r.running ? <span className={styles.mute}> · {t(key("soFar"))}</span> : null}</span>
      ),
    },
    { key: "cases", header: t(key("tileCases")), render: (r) => num(r.cases) },
    { key: "first", header: t(key("tileFirstAnswer")), render: (r) => num(r.firstAnswer) },
    { key: "ontime", header: t(key("tileOnTime")), render: (r) => num(r.onTime, " %") },
    { key: "using", header: t(key("tileUsing")), render: (r) => num(r.using, " %") },
  ];
  return (
    <SectionCard title={t(key("weekTitle"))} name="weeks">
      <DataTable columns={weekColumns} rows={rows} rowKey={(r) => r.monday} empty="" testId="pilot-weeks" />
    </SectionCard>
  );
}
