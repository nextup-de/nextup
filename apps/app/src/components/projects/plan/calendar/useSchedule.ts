"use client";
// Giving a step its day on the Calendar: by dragging it, or in the small menu that asks for a date.
import { useState, type DragEvent } from "react";
import { useDemo } from "@/components/dashboard/DemoProvider";
import { dropOnDay } from "@/features/projects/calendar-view";
import type { ReducedProject } from "@/features/projects/types";
import type { useSend } from "../../parts";
import type { useDayMap } from "./days";

export type Schedule = ReturnType<typeof useSchedule>;
/** The same step's menu can open at its chip on a day, or in the drawer of steps without a day. */
type MenuPlace = "chip" | "drawer";
type Options = { send: ReturnType<typeof useSend>; map: ReturnType<typeof useDayMap>; noWorkday: string };

export function useSchedule(p: ReducedProject, { send, map, noWorkday }: Options) {
  const { act } = useDemo();
  const [dragged, setDragged] = useState<string | null>(null);
  /** The date the dragged step is over. */
  const [over, setOver] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ stepId: string; from: MenuPlace } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const endDrag = () => { setDragged(null); setOver(null); };
  const place = (stepId: string, day: number | null) => {
    const step = p.steps.find((s) => s.id === stepId);
    const event = step && dropOnDay(step, day);
    endDrag();
    if (!step || !event) return;
    send(event.type, event.payload, () => act.project.editStep(p.id, step.id, { dueDay: day }));
  };
  const isMenuOpen = (stepId: string, from: MenuPlace) => menu?.stepId === stepId && menu.from === from;

  return {
    dragged, over, setOver, error, isMenuOpen,
    dropOn: (day: number | null) => { if (dragged) place(dragged, day); },
    /** Makes an element the handle by which a step is dragged. */
    dragProps: (stepId: string) => ({
      onDragStart: (e: DragEvent) => {
        setDragged(stepId);
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", stepId);
      },
      onDragEnd: endDrag,
    }),
    toggleMenu: (stepId: string, from: MenuPlace) => {
      setMenu(isMenuOpen(stepId, from) ? null : { stepId, from });
      setError(null);
    },
    closeMenu: () => setMenu(null),
    /** A date from the menu; one the company does not work on is refused with a sentence. */
    pickDate: (stepId: string, date: string) => {
      const day = map.dayOf(date);
      if (day === null) { setError(noWorkday); return; }
      setMenu(null);
      place(stepId, day);
    },
  };
}
