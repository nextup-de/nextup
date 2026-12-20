"use client";
// Whether a CSS media query matches, kept live as the window changes. False on the server and in the first paint
// (the server snapshot), as each page that read matchMedia by hand had it.
import { useSyncExternalStore } from "react";

/** The phone layout (docs/RESPONSIVE.md). */
export const PHONE_QUERY = "(max-width: 760px)";
export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

// One subscribe function per query, so React keeps its subscription across renders.
const subscribers = new Map<string, (onChange: () => void) => () => void>();
function subscribeTo(query: string): (onChange: () => void) => () => void {
  let subscribe = subscribers.get(query);
  if (!subscribe) {
    subscribe = (onChange) => {
      const m = window.matchMedia(query);
      m.addEventListener("change", onChange);
      return () => m.removeEventListener("change", onChange);
    };
    subscribers.set(query, subscribe);
  }
  return subscribe;
}

export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(subscribeTo(query), () => window.matchMedia(query).matches, () => false);
}

export const usePhone = (): boolean => useMediaQuery(PHONE_QUERY);
export const useReducedMotion = (): boolean => useMediaQuery(REDUCED_MOTION_QUERY);
