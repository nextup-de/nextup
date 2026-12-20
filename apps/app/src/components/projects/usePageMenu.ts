"use client";
// The ⋯ menu of an event-backed page row: which row it is open on and at which section, the rename draft, and one
// save at a time (busy, its error). Escape closes it unless a save is under way; closing gives focus back.
import { useEffect, useRef, useState } from "react";
import { useT } from "@/i18n/client";
import type { PageActOutcome } from "./page/usePageActs";

type PageMenu = { id: string; x: number; y: number; section?: "rename" | "icons" | "merge" | "removed" };

export function usePageMenu() {
  const t = useT();
  const [menu, setMenu] = useState<PageMenu | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const menuPanel = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!menu) return;
    const previous = document.activeElement;
    menuPanel.current?.querySelector<HTMLElement>("input, button:not(:disabled)")?.focus();
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape" && !pending.current) setMenu(null); };
    window.addEventListener("keydown", escape);
    return () => { window.removeEventListener("keydown", escape); if (previous instanceof HTMLElement && previous.isConnected) previous.focus(); };
  }, [menu]);
  const send = async (go: () => Promise<PageActOutcome>, done?: () => void) => {
    if (pending.current) return;
    pending.current = true; setBusy(true); setError(null);
    try {
      const result = await go();
      if (result.ok) { done?.(); setMenu(null); }
      else setError(result.error);
    } catch { setError(t("projectPages.notSaved")); }
    finally { pending.current = false; setBusy(false); }
  };
  return { menu, setMenu, draft, setDraft, busy, error, setError, menuPanel, send };
}
