"use client";
import { useEffect, useState } from "react";

/**
 * Which card stands open on an opened item: "author", "d:<dept id>", "p:<name>" or "f:<feed index>", and the member picked in a department's.
 * A click outside a chip or its popover closes it; Escape closes it before the inbox hears it.
 */
export function useOpenCard() {
  const [open, setOpen] = useState<string | null>(null);
  const [member, setMember] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const close = () => { setOpen(null); setMember(null); };
    const onDown = (e: MouseEvent) => { if (!(e.target instanceof Element && e.target.closest("[data-aff]"))) close(); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopImmediatePropagation(); close(); } };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey, true);
    return () => { document.removeEventListener("mousedown", onDown); window.removeEventListener("keydown", onKey, true); };
  }, [open]);

  const toggle = (key: string) => { setOpen((now) => (now === key ? null : key)); setMember(null); };
  return { open, member, setMember, toggle };
}
export type OpenCard = ReturnType<typeof useOpenCard>;
