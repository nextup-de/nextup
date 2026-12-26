"use client";
import { useAct } from "@/components/workspace/contexts";
import type { ReducedProject } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import { useSend } from "../parts";
import { DaysWhyForm } from "./DaysWhyForm";

/** The sheet to move the date: a new date and why. */
export function DoneByForm({ p, onClose }: { p: ReducedProject; onClose: () => void }) {
  const act = useAct();
  const t = useT();
  const send = useSend(p);
  return (
    <DaysWhyForm
      title={t("projectMove.doneByMoveTitle")} testId="done-by" daysLabel={t("projectMove.doneByInDays")}
      says={(date) => t("projectMove.doneByNew", { date })} saveLabel={t("projectMove.doneBySave")}
      onSave={(doneBy, why) => send("project.doneby.moved", { doneBy, why }, () => act.project.moveDoneBy(p.id, doneBy, why))} onClose={onClose}
    />
  );
}
