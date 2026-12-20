"use client";
// Dragging an event-backed page row with the pointer: past 5px a row follows; dropped on the outer quarters of
// another row it moves before or after it, on its middle half it asks to merge (features/projects/page-drag.ts).
// A drag that ended swallows the click it would otherwise make on the link.
import { useRef, useState } from "react";
import { dropIntent } from "@/features/projects/page-drag";
import type { ProjectPage } from "@/features/projects/types";

type PageDrop = { id: string; over: string | null; intent: ReturnType<typeof dropIntent> };

export function usePageDrag({ pages, editor, busy, onMove, onMerge }: {
  pages: ProjectPage[]; editor: boolean; busy: boolean;
  onMove: (id: string, before: string | null) => void; onMerge: (from: string, into: string) => void;
}) {
  const [drag, setDrag] = useState<PageDrop | null>(null);
  const pointer = useRef<{ id: string; x: number; y: number; active: boolean; drop: PageDrop } | null>(null);
  const suppressClick = useRef(false);
  const finishDrag = () => {
    const source = pointer.current;
    pointer.current = null; setDrag(null);
    if (!source?.active) return;
    suppressClick.current = true;
    window.setTimeout(() => { suppressClick.current = false; }, 0);
    const { id, over, intent } = source.drop;
    if (!over || !intent) return;
    if (intent === "into") { onMerge(id, over); return; }
    const rest = pages.filter((page) => page.id !== id);
    const at = rest.findIndex((page) => page.id === over);
    if (at >= 0) onMove(id, intent === "before" ? over : rest[at + 1]?.id ?? null);
  };
  const onClickCapture = (event: React.MouseEvent) => { if (suppressClick.current) { event.preventDefault(); event.stopPropagation(); suppressClick.current = false; } };
  const onPointerMove = (event: React.PointerEvent<HTMLElement>) => {
    const source = pointer.current;
    if (!source || !editor || busy) return;
    if (!source.active && Math.hypot(event.clientX - source.x, event.clientY - source.y) < 5) return;
    source.active = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    const row = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-page-id]");
    const over = row?.dataset.pageId ?? null;
    const rect = row?.getBoundingClientRect();
    const intent = rect ? dropIntent(rect.top, rect.height, event.clientY, source.id === over, source.id === "overview") : null;
    source.drop = { id: source.id, over, intent }; setDrag(source.drop);
  };
  const cancelDrag = () => { pointer.current = null; setDrag(null); };
  const startDrag = (event: React.PointerEvent<HTMLElement>, id: string) => {
    suppressClick.current = false;
    if (!editor || busy || event.button !== 0 || (event.target as HTMLElement).closest("button")) return;
    event.preventDefault(); // Keep native link dragging from taking over the pointer gesture.
    pointer.current = { id, x: event.clientX, y: event.clientY, active: false, drop: { id, over: null, intent: null } };
  };
  return { drag, onClickCapture, onPointerMove, finishDrag, cancelDrag, startDrag };
}
