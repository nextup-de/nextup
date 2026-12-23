"use client";
// Sending a step's new dates from the Timeline, and the note that says what moved and takes it back.
import { useRef, useState } from "react";
import { useAct, useWorkspace } from "@/components/workspace/contexts";
import type { DateEdit } from "@/features/projects/timeline-view";
import type { ReducedProject } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import { useSend } from "../../parts";

const TOAST_MS = 8000;

export function useDateEdits(p: ReducedProject) {
  const { f } = useWorkspace();
  const act = useAct();
  const t = useT();
  const send = useSend(p);
  const [toast, setToast] = useState<{ text: string; undo: () => void } | null>(null);
  const timer = useRef<number | null>(null);

  const sendDates = (stepId: string, dates: DateEdit["edit"]) =>
    send("project.step.edited", { stepId, ...dates }, () => act.project.editStep(p.id, stepId, dates));

  /** The due day when it moved, else the start, else the step itself: both dates were cleared. */
  const whatMoved = ({ dueDay, startDay }: DateEdit["edit"], stepText: string): string => {
    if (typeof dueDay === "number") return t("projectPlan.timelineDueMoved", { date: f(dueDay) });
    if (typeof startDay === "number") return t("projectPlan.timelineStartMoved", { date: f(startDay) });
    return stepText;
  };

  const apply = (stepId: string, change: DateEdit) => {
    const step = p.steps.find((s) => s.id === stepId);
    if (!step || !sendDates(stepId, change.edit)) return;
    if (timer.current) window.clearTimeout(timer.current);
    setToast({ text: whatMoved(change.edit, step.text), undo: () => { sendDates(stepId, change.undo); setToast(null); } });
    timer.current = window.setTimeout(() => setToast(null), TOAST_MS);
  };
  return { toast, apply };
}
