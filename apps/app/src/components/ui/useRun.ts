"use client";
import { useState, useTransition } from "react";
import type { MessageKey } from "@/i18n";
import type { ActionFail, ActionOk } from "@/lib/action-result";

/** Runs a server action, keeps why it was refused or that it went through, and calls `after` when it did. */
export function useRun() {
  const [error, setError] = useState<MessageKey | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const run = <T,>(call: () => Promise<ActionOk<T> | ActionFail>, after?: (data: T) => void) =>
    start(async () => {
      const r = await call();
      setError(r.ok ? null : r.error);
      setSaved(r.ok);
      if (r.ok) after?.(r.data);
    });
  return { error, saved, pending, run, clear: () => { setError(null); setSaved(false); } };
}
