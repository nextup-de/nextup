"use client";
import { useState } from "react";
import { useEscape, usePressOutside } from "@/components/ui/dismiss";

/**
 * Which card stands open on an opened item: "author", "d:<dept id>", "p:<name>" or "f:<feed index>", and the member picked in a department's.
 * A click outside a chip or its popover closes it; Escape closes it before the inbox hears it.
 */
export function useOpenCard() {
  const [open, setOpen] = useState<string | null>(null);
  const [member, setMember] = useState<string | null>(null);

  const close = () => { setOpen(null); setMember(null); };
  usePressOutside(open !== null, "[data-aff]", close);
  useEscape(open !== null, close, true);

  const toggle = (key: string) => { setOpen((now) => (now === key ? null : key)); setMember(null); };
  return { open, member, setMember, toggle };
}
export type OpenCard = ReturnType<typeof useOpenCard>;
