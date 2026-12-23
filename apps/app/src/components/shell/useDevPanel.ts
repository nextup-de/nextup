"use client";
// The dev panel's own state (DevPanel.tsx): which of its two pages is open, the "Set as default" outcome, whether
// the raise page can be filled, and the click outside that closes it.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useDemoTools, useShell, useShellState } from "@/components/workspace/contexts";
import { DOTS_DEFAULT } from "@/features/design/dots";
import { hasDevFill, subscribeDevFill } from "@/components/shell/devFill";

export function useDevPanel() {
  const { setDev } = useShell();
  const { dots } = useDemoTools();
  const { dev } = useShellState();
  const [page, setPage] = useState<"demo" | "design">("demo");
  const [saved, setSaved] = useState<string | null>(null); // the "Set as default" outcome
  const canSave = process.env.NODE_ENV === "development"; // the default is a source file: localhost writes it
  const isDefault = dots.dotsStrength === DOTS_DEFAULT.dotsStrength && dots.dotSpacing === DOTS_DEFAULT.dotSpacing;
  const box = useRef<HTMLDivElement>(null);
  const canFill = useSyncExternalStore(subscribeDevFill, hasDevFill, () => false); // the raise page's start view is open

  // A click outside the panel closes it.
  useEffect(() => {
    if (!dev) return;
    const onDown = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setDev(false); };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [dev, setDev]);

  return { page, setPage, saved, setSaved, canSave, isDefault, box, canFill };
}
