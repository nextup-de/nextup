"use client";
import { useAct } from "@/components/workspace/contexts";
import { PAUSE_MAX_DAYS } from "@/features/clock/kinds/project";
import type { ReducedProject } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import { useSend } from "../parts";
import { DaysWhyForm } from "./DaysWhyForm";

/** The sheet to pause: for how many days (at most PAUSE_MAX_DAYS) and why. */
export function PauseForm({ p, onClose }: { p: ReducedProject; onClose: () => void }) {
  const act = useAct();
  const t = useT();
  const send = useSend(p);
  return (
    <DaysWhyForm
      title={t("projectMove.pauseTitle")} daysLabel={t("projectMove.pauseInDays", { max: PAUSE_MAX_DAYS })} max={PAUSE_MAX_DAYS}
      says={(date) => t("projectMove.pauseUntil", { date })} saveLabel={t("projectMove.pauseSave")}
      onSave={(untilDay, why) => send("project.paused", { why, untilDay }, () => act.project.pause(p.id, why, untilDay))} onClose={onClose}
    />
  );
}
