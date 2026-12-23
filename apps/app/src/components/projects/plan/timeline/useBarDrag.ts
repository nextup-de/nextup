"use client";
// Dragging a bar of the Timeline, or one of its ends: whole days, shown while dragging and sent on release.
import { useState, type PointerEvent } from "react";
import { barOf, dragEdit, type Bar, type DateEdit } from "@/features/projects/timeline-view";
import type { Step } from "@/features/projects/types";

type Part = "move" | "start" | "end";
export type BarDrag = ReturnType<typeof useBarDrag>;

type Options = {
  steps: readonly Step[];
  /** How wide a day is on the grid. */
  dayPx: number;
  canEdit: (step: Step) => boolean;
  onChange: (stepId: string, change: DateEdit) => void;
};

export function useBarDrag({ steps, dayPx, canEdit, onChange }: Options) {
  const [drag, setDrag] = useState<{ stepId: string; part: Part; x: number; days: number } | null>(null);
  return {
    stepId: drag?.stepId ?? null,
    begin: (e: PointerEvent, step: Step, part: Part) => {
      if (!canEdit(step) || e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      setDrag({ stepId: step.id, part, x: e.clientX, days: 0 });
    },
    move: (e: PointerEvent) => { if (drag) setDrag({ ...drag, days: Math.round((e.clientX - drag.x) / dayPx) }); },
    end: () => {
      if (!drag) return;
      const step = steps.find((s) => s.id === drag.stepId);
      const change = step ? dragEdit(step, drag) : null;
      setDrag(null);
      if (change) onChange(drag.stepId, change);
    },
    cancel: () => setDrag(null),
    /** The bar as it would be if the drag ended now. */
    barOf: (step: Step): Bar => {
      const change = drag?.stepId === step.id ? dragEdit(step, drag) : null;
      return barOf(change ? { ...step, ...change.edit } : step);
    },
  };
}
