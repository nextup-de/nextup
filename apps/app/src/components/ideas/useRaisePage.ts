"use client";
// Every hook of the raise page (Raise.tsx), in the order the page calls them: its state, what it reads off it,
// keeping it in step with the URL and a follow-up's start. What the page builds from it after the person is known
// (raiseChatView.ts, raiseAnalysis.ts, raiseHandlers.ts, raisePublishing.ts) is plain code, not hooks.
import { useRaiseState } from "./useRaiseState";
import { useRaiseDerived } from "./useRaiseDerived";
import { useRaiseSync } from "./useRaiseSync";
import { useFollowUpStart } from "./useFollowUpStart";
import type { RaiseScript } from "./raiseScript";

export type RaiseDerived = ReturnType<typeof useRaiseDerived>;

export function useRaisePage(script: RaiseScript | null) {
  const st = useRaiseState(script);
  const d = useRaiseDerived(st);
  const toStart = useRaiseSync(st, d);
  useFollowUpStart(st);
  return { ...st, ...d, toStart };
}

export type RaiseCtx = ReturnType<typeof useRaisePage>;
