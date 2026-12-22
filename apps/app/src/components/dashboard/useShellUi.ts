"use client";
// The shell's passing state in DemoProvider: the search text, the open popover, the input sheet, the toast
// and the dev panel, with ⌘K / Escape.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { DemoContext, Pop, Sheet, ShellState } from "./DemoProvider";

export function useShellUi() {
  const [q, setQ] = useState("");
  const [pop, setPop] = useState<Pop | null>(null);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [dev, setDev] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ⌘K / Ctrl+K focuses the search box; Escape closes whatever is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        document.getElementById("nh-search")?.focus();
        setPop("search");
      } else if (e.key === "Escape") {
        const el = document.getElementById("nh-search");
        if (el && e.target === el) return; // the box clears its text first, closes on the second press
        el?.blur();
        setPop(null); setQ(""); setSheet(null); setDev(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const showToast = useCallback((msg: string) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast(msg);
    toastTimer.current = setTimeout(() => setToast(null), 3600);
  }, []);

  // Close the popovers; the dev panel stays open so settings can be changed in a row.
  const closeAll = useCallback(() => { setPop(null); setQ(""); }, []);

  const togglePop = useCallback((p: Pop) => setPop((cur) => (cur === p ? null : p)), []);
  const openSheet = useCallback<DemoContext["openSheet"]>((kind, id, init) => { setSheet({ kind, id, text: "", picked: null, people: [], ...init }); setPop(null); }, []);
  const closeSheet = useCallback(() => setSheet(null), []);
  const patchSheet = useCallback((p: Partial<Sheet>) => setSheet((s) => (s ? { ...s, ...p } : s)), []);

  const sheetOpen = sheet !== null;
  const shell = useMemo<ShellState>(() => ({ pop, sheetOpen, toast, dev }), [pop, sheetOpen, toast, dev]);
  return { q, sheet, shell, setQ, setPop, togglePop, setSheet, openSheet, closeSheet, patchSheet, setDev, showToast, closeAll };
}
