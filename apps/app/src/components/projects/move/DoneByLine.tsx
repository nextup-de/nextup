"use client";
// "Done by 12 Nov", in the one red the board uses once it is late; for whoever may, a sheet (from the Manage menu) to move it: a new date and why
// (the lead once, then the sponsor and managers). One project.doneby.moved event.
import { useWorkspace } from "@/components/workspace/contexts";
import type { ReducedProject } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import styles from "./Move.module.css";
import { useMoveView } from "./useMoveView";

/** The done-by date under the title: read-only. Moving it is in the head's Manage menu (DoneByForm). */
export function DoneByLine({ p }: { p: ReducedProject }) {
  const { f } = useWorkspace();
  const t = useT();
  const v = useMoveView(p);
  if (p.status !== "running" || v.doneBy === null) return null;
  return (
    <p className={styles.doneBy} data-late={v.doneByLate ? "true" : undefined} data-testid="done-by-line">
      {t("projectMove.doneByLine", { date: f(v.doneBy) })}{v.doneByLate ? " · " + t("projectMove.doneByLateTag") : ""}
    </p>
  );
}

/** Whoever may move the date: true while the Manage menu should offer it. */
export function useCanMoveDoneBy(p: ReducedProject): boolean {
  const v = useMoveView(p);
  return p.status === "running" && v.doneBy !== null && v.canMoveDoneBy;
}
