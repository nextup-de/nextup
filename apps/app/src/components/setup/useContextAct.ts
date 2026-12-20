"use client";
import { useState, useTransition } from "react";
import type { MessageKey } from "@/i18n";
import type { ContextActionResult } from "@/server/actions/settings/setup-context";

/** Runs one context action and keeps what it refused. */
export function useContextAct() {
  const [error, setError] = useState<MessageKey | null>(null);
  const [pending, start] = useTransition();
  const run = (call: () => Promise<ContextActionResult>) => start(async () => {
    const r = await call();
    setError(r.ok ? null : r.error);
  });
  return { error, pending, run };
}
