"use client";
// The projects run across units, with the units as a column.
import Link from "next/link";
import { useWorkspace } from "@/components/workspace/contexts";
import { DataTable, DeptChip, ShowAll, useCapped } from "@/components/ui/elements";
import type { ReducedProject } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import { ref } from "./projectRef";
import styles from "./Area.module.css";

export function AcrossUnits({ rows }: { rows: { project: ReducedProject; units: string[] }[] }) {
  const { href, deptName } = useWorkspace();
  const t = useT();
  const capped = useCapped(rows);
  return (
    <>
      <DataTable
        rows={capped.shown}
        rowKey={(r) => r.project.id}
        empty={t("progress.collabUnitsEmpty")}
        columns={[
          { key: "project", header: t("progress.collabColProject"), width: "minmax(0, 2fr)", render: (r) => <Link href={href("/projects/" + r.project.id)} className={styles.link}>{ref(r.project)}</Link> },
          { key: "units", header: t("progress.collabColUnits"), width: "minmax(0, 2fr)", render: (r) => <span className={styles.chips}>{r.units.map((u) => <DeptChip key={u} name={deptName(u)} />)}</span> },
          { key: "lead", header: t("progress.collabColLead"), width: "minmax(0, 1fr)", render: (r) => r.project.lead },
          { key: "status", header: t("progress.collabColStatus"), width: "minmax(0, 1fr)", render: (r) => t(("projects.status_" + r.project.status) as "projects.status_planning") },
        ]}
      />
      <ShowAll list={capped} showAll={(count) => t("common.showAll", { count })} showLess={t("common.showLess")} />
    </>
  );
}
