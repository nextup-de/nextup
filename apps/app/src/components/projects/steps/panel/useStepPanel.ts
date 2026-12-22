"use client";
// The state of the open step's panel, what it sends, and how the keyboard and the focus behave in it.
import { useEffect, useRef, useState, type RefObject } from "react";
import { useDemo } from "@/components/dashboard/DemoProvider";
import { keepTabInside } from "@/components/ui/dialogKeys";
import type { ReducedProject, Step, StepColumn } from "@/features/projects/types";
import { useRights, useSend } from "../../parts";

export type StepPanelState = ReturnType<typeof useStepPanel>;

export function useStepPanel(p: ReducedProject, step: Step, panel: RefObject<HTMLDivElement | null>, onClose: () => void) {
  const { act } = useDemo();
  const rights = useRights(p);
  const send = useSend(p);
  const [openMenu, setOpenMenu] = useState<"status" | "actions" | null>(null);
  const [blocking, setBlocking] = useState(false);
  const [removing, setRemoving] = useState(false);

  // The focus goes into the panel and back to what opened it.
  const previousFocus = useRef<HTMLElement | null>(null);
  useEffect(() => {
    previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    panel.current?.focus();
    return () => previousFocus.current?.focus();
  }, [panel]);

  // A press outside an open menu closes it.
  useEffect(() => {
    if (openMenu === null) return;
    const dismiss = (e: PointerEvent) => {
      if (!(e.target instanceof Element) || !e.target.closest('[data-panel-menu="true"]')) setOpenMenu(null);
    };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [openMenu]);

  /** Escape closes the innermost thing that is open: a menu, the blocked form, the removal question, then the panel. */
  const escape = () => {
    if (openMenu !== null) {
      panel.current?.querySelector<HTMLButtonElement>('button[aria-expanded="true"]')?.focus();
      setOpenMenu(null);
    } else if (blocking) setBlocking(false);
    else if (removing) setRemoving(false);
    else onClose();
  };

  return {
    rights,
    canEdit: rights.editStep(step),
    canMove: rights.moveStep(step),
    openMenu, setOpenMenu, blocking, setBlocking, removing, setRemoving,
    change: (change: Parameters<typeof act.project.editStep>[2]) =>
      send("project.step.edited", { stepId: step.id, ...change }, () => act.project.editStep(p.id, step.id, change)),
    move: (to: StepColumn) =>
      send("project.step.moved", { stepId: step.id, to }, () => act.project.moveStep(p.id, step.id, to)),
    // Handled on the panel itself, not on the document (components/ui/dialogKeys useDialogKeys): the board and the page under it
    // also close on Escape, and must not see this one.
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        escape();
      }
      keepTabInside(e, panel.current);
    },
  };
}
