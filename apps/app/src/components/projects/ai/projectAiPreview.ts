"use client";
// A stand-in: whether the NextUp AI side chat is open, remembered in this browser's localStorage. Missing: a setting kept with the
// person, so that another browser or device opens it the same way.
import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
const read = (key: string): boolean => { try { return window.localStorage.getItem(key) === "open"; } catch { return false; } };
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

/** Whether the chat is open, and a setter. The server draws it closed. A project's chat and an idea's are remembered apart. */
export function useProjectAiOpen(key = "nh.projectAi"): [boolean, (open: boolean) => void] {
  const open = useSyncExternalStore(subscribe, () => read(key), () => false);
  const set = (v: boolean) => {
    try { window.localStorage.setItem(key, v ? "open" : "closed"); } catch { /* storage off */ }
    listeners.forEach((fn) => fn());
  };
  return [open, set];
}
