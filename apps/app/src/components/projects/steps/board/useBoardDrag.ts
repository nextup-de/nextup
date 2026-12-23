"use client";
// Dragging a card on the Board, with the mouse or by its handle on a touch screen: which card moves, where it would land,
// whether that is allowed, and what a drop sends.
import { useRef, useState } from "react";
import { useDemo } from "@/components/dashboard/DemoProvider";
import { dropOutcome, type BoardTarget } from "@/features/projects/board-view";
import type { ReducedProject, Step, StepColumn } from "@/features/projects/types";
import type { useRights, useSend } from "../../parts";

export type BoardDrag = ReturnType<typeof useBoardDrag>;

/** The first card in the column whose middle is below the pointer: the drop goes before it. */
function cardBelow(cell: HTMLElement, y: number, dragged: string): string | null {
  const isBelow = (card: HTMLElement) => {
    const { top, height } = card.getBoundingClientRect();
    return y < top + height / 2;
  };
  const cards = [...cell.querySelectorAll<HTMLElement>("[data-step]")];
  return cards.find((card) => card.dataset.step !== dragged && isBelow(card))?.dataset.step ?? null;
}

type Options = {
  rights: ReturnType<typeof useRights>;
  send: ReturnType<typeof useSend>;
  /** The lanes are people, so a drop can also change the owner. */
  byPerson: boolean;
  /** How the Board names a person. */
  ownerName: (userId: string | null) => string;
};

export function useBoardDrag(p: ReducedProject, { rights, send, byPerson, ownerName }: Options) {
  const { act } = useDemo();
  // The refs are what the drag events read between two renders; the states draw the card, the drop line and the ghost.
  const dragRef = useRef<string | null>(null);
  const spotRef = useRef<BoardTarget | null>(null);
  const [stepId, setStepId] = useState<string | null>(null);
  const [spot, setSpot] = useState<BoardTarget | null>(null);
  const [ghost, setGhost] = useState<{ x: number; y: number } | null>(null);
  /** A step dropped on Blocked waits here until the form says what it waits for. */
  const [blocked, setBlocked] = useState<{ step: Step; target: BoardTarget } | null>(null);

  const start = (id: string) => { dragRef.current = id; setStepId(id); };
  const over = (target: BoardTarget | null) => { spotRef.current = target; setSpot(target); };
  const end = () => { dragRef.current = null; setStepId(null); over(null); setGhost(null); };

  const keepsOwner = (step: Step, target: BoardTarget) =>
    target.ownerUserId === undefined || target.ownerUserId === (step.ownerUserId ?? null);

  const isAllowed = (step: Step, target: BoardTarget): boolean => {
    const why = target.column === "blocked" ? step.why || "probe" : undefined;
    const move = rights.check("project.step.moved", { stepId: step.id, to: target.column, why });
    return move.ok && (keepsOwner(step, target) || rights.editStep(step));
  };

  /** The owner of the lane the card was dropped in; nothing to send when it is the same person. */
  const reassign = (step: Step, target: BoardTarget) => {
    if (target.ownerUserId === undefined || keepsOwner(step, target)) return;
    const change = { ownerUserId: target.ownerUserId, owner: ownerName(target.ownerUserId) };
    send("project.step.edited", { stepId: step.id, ...change }, () => act.project.editStep(p.id, step.id, change));
  };

  const drop = () => {
    const step = p.steps.find((s) => s.id === dragRef.current);
    const target = spotRef.current;
    end();
    if (!step || !target) return;
    const outcome = dropOutcome(step, { ...target, allowed: isAllowed(step, target) });
    if (outcome === "refused") return;
    if (outcome === "ask-blocked") { setBlocked({ step, target }); return; }
    const staysPut = step.column === target.column && target.before === step.id;
    if (staysPut) { reassign(step, target); return; }
    const why = step.column === "blocked" ? step.why : undefined;
    const moved = send("project.step.moved", { stepId: step.id, to: target.column, before: target.before, why },
      () => act.project.moveStep(p.id, step.id, target.column, why, target.before));
    if (moved) reassign(step, target);
  };

  /** The handle follows the pointer itself: the browser's own drag does not work by touch. */
  const point = (e: React.PointerEvent) => {
    if (!dragRef.current) return;
    setGhost({ x: e.clientX, y: e.clientY });
    const cell = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-board-column]");
    if (!cell) { over(null); return; }
    const lane = byPerson ? { ownerUserId: cell.dataset.owner || null } : {};
    over({ column: cell.dataset.boardColumn as StepColumn, ...lane, before: cardBelow(cell, e.clientY, dragRef.current) });
  };

  const step = p.steps.find((s) => s.id === stepId);
  return {
    /** The card on the move. */
    step, spot, ghost, blocked, setBlocked, start, over, end, drop, point, reassign,
    canDropOn: (target: BoardTarget): boolean => step !== undefined && dropOutcome(step, { ...target, allowed: isAllowed(step, target) }) !== "refused",
    grab: (e: React.PointerEvent, id: string) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      start(id);
      setGhost({ x: e.clientX, y: e.clientY });
    },
  };
}
