"use client";
import { useState, useTransition } from "react";
import type { MessageKey } from "@/i18n";
import type { OrgResult } from "@/server/actions/settings/org";

/** Runs one or more org actions, shows what was refused, and calls `after` when all went through. */
export function useRun() {
  const [error, setError] = useState<MessageKey | null>(null);
  const [pending, start] = useTransition();
  const run = (call: () => Promise<OrgResult>, after?: () => void) =>
    start(async () => {
      const r = await call();
      setError(r.ok ? null : r.error);
      if (r.ok) after?.();
    });
  return { error, pending, run, clear: () => setError(null) };
}
