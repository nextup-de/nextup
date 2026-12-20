"use client";
// The pilot report card: the selected week by unit, in tree order (nothing here sorts or ranks, D3).
import { DataTable, SectionCard, TooFewToShow, type Column } from "@/components/ui/elements";
import type { ZiRow } from "@/features/metrics/types";
import { useFormat, useT } from "@/i18n/client";
import { pilotKey as key, pilotNum } from "./pilotLabels";

export function PilotUnitsCard({ units }: { units: ZiRow[] }) {
  const t = useT();
  const f = useFormat();
  const unitColumns: Column<ZiRow>[] = [
    {
      key: "unit", header: t(key("colUnit")), width: "minmax(0, 1.6fr)",
      render: (u) => <span style={{ paddingLeft: `${u.depth * 16}px` }}>{u.label}</span>,
    },
    { key: "people", header: t(key("colPeople")), render: (u) => f.number(u.headcount) },
    {
      key: "using", header: t(key("colUsing")),
      render: (u) => (u.hidden ? <TooFewToShow title={t(key("tooFewToShow"))} why={t(key("unitsHint"))} /> : pilotNum(f, u.participationPct, " %")),
    },
    { key: "cases", header: t(key("colCases")), render: (u) => (u.hidden || u.ideasPer100 === null ? "–" : f.number(Math.round(u.ideasPer100) / 10)) },
  ];
  return (
    <SectionCard title={t(key("unitsTitle"))} hint={t(key("unitsHint"))} name="units">
      <DataTable columns={unitColumns} rows={units} rowKey={(u) => u.unitId ?? u.label} empty="" testId="pilot-units" />
    </SectionCard>
  );
}
