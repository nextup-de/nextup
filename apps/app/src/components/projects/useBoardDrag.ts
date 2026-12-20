"use client";
// Moving cards on the board: the card in hand, where it would land, and a drop on Blocked waiting for its reason.
// Mouse and keyboard drag the HTML5 way; touch drags by a grip with pointer events (the `grip` handlers).
import { useRef, useState } from "react";
import { useDemo } from "@/components/dashboard/DemoProvider";
import type { board } from "@/features/projects/selectors";
import type { ReducedProject, Step, StepColumn } from "@/features/projects/types";
import { useRights, useSend } from "./parts";

/** Where a dragged card would land: above `before`, or at the foot of `col`. */
export type Spot = { col: StepColumn; before: string | null };

/** The touch drag's handlers, from the board. */
export type Grip = { down: (e: React.PointerEvent, s: Step) => void; move: (e: React.PointerEvent) => void; up: () => void; cancel: () => void };

export function useBoardDrag(p: ReducedProject, cols: ReturnType<typeof board>) {
  const { act } = useDemo();
  const r = useRights(p);
  const send = useSend(p);
  // Drag and drop: the card in hand, where it would land, and a drop on Blocked waiting for its reason.
  const [drag, setDrag] = useState<string | null>(null);
  const [spot, setSpot] = useState<Spot | null>(null);
  const [askBlock, setAskBlock] = useState<Spot & { id: string } | null>(null);
  const dragged = p.steps.find((s) => s.id === drag) ?? null;
  const end = () => { setDrag(null); setSpot(null); };

  const moveTo = (s: Step, at: Spot, why?: string) =>
    send("project.step.moved", { stepId: s.id, to: at.col, why, before: at.before }, () => act.project.moveStep(p.id, s.id, at.col, why, at.before));

  const drop = () => {
    const s = dragged;
    const at = spot;
    end();
    if (!s || !at || !r.moveStep(s)) return;
    if (s.column === at.col) {
      // Dropped where it already is: nothing to record.
      const ids = cols[at.col].map((x) => x.id);
      const next = ids[ids.indexOf(s.id) + 1] ?? null;
      if (at.before === s.id || at.before === next) return;
      moveTo(s, at, s.why || undefined); // a reorder keeps a blocked step's reason
      return;
    }
    if (at.col === "blocked") setAskBlock({ ...at, id: s.id }); // a blocked step needs its reason first
    else moveTo(s, at);
  };

  /** Over a card: the top half puts the dragged card above it, the bottom half below it. */
  const overCard = (e: React.DragEvent, col: StepColumn, s: Step) => {
    if (!dragged) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    const box = e.currentTarget.getBoundingClientRect();
    const list = cols[col];
    const k = list.findIndex((x) => x.id === s.id);
    const before = e.clientY < box.top + box.height / 2 ? s.id : list[k + 1]?.id ?? null;
    if (spot?.col !== col || spot.before !== before) setSpot({ col, before });
  };

  // Touch: phones have no HTML5 drag, so each card has a grip that drags by pointer events. The finger's
  // point says which column and which card it is over; near the board's edge the columns scroll along.
  const boardRef = useRef<HTMLDivElement>(null);
  const [ghost, setGhost] = useState<{ x: number; y: number; text: string } | null>(null);
  const grip: Grip = {
    down: (e: React.PointerEvent, s: Step) => {
      if (!r.moveStep(s)) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      setDrag(s.id);
      setGhost({ x: e.clientX, y: e.clientY, text: s.text });
    },
    move: (e: React.PointerEvent) => {
      if (!dragged) return;
      setGhost((g) => (g ? { ...g, x: e.clientX, y: e.clientY } : g));
      const b = boardRef.current;
      if (b) {
        const box = b.getBoundingClientRect();
        if (e.clientX > box.right - 40) b.scrollLeft += 14;
        else if (e.clientX < box.left + 40) b.scrollLeft -= 14;
      }
      const under = document.elementFromPoint(e.clientX, e.clientY);
      const colEl = under?.closest<HTMLElement>('[role="group"][data-col]');
      const col = colEl?.dataset.col as StepColumn | undefined;
      if (!col || !(col in cols)) return;
      // The first card (not the one in hand) whose middle is below the finger: read from the cards'
      // places, not from what is under the finger - the drop line itself shifts the cards as it appears.
      const next = colEl
        ? [...colEl.querySelectorAll<HTMLElement>("article[data-step]")].find((c) => {
            if (c.dataset.step === dragged.id) return false;
            const box = c.getBoundingClientRect();
            return e.clientY < box.top + box.height / 2;
          })
        : undefined;
      const before = next?.dataset.step ?? null;
      if (spot?.col !== col || spot.before !== before) setSpot({ col, before });
    },
    up: () => { setGhost(null); drop(); },
    cancel: () => { setGhost(null); end(); },
  };

  return { drag, setDrag, spot, setSpot, askBlock, setAskBlock, dragged, end, drop, overCard, boardRef, ghost, grip };
}
