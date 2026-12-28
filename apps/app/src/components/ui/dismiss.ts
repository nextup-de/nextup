"use client";
// What closes a menu, a popover or a sheet from outside it: Escape, and a press elsewhere. A modal dialog has more to
// do with the keyboard (it keeps Tab inside and gives the focus back): dialogKeys.ts.
import { useEffect, useEffectEvent, type RefObject } from "react";

/** While `on`, Escape calls `close`. `first`: before the page hears it, for something open inside a page that also closes on Escape. */
export function useEscape(on: boolean, close: () => void, first = false): void {
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.key !== "Escape") return;
    if (first) e.stopImmediatePropagation();
    close();
  });
  useEffect(() => {
    if (!on) return;
    const listen = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", listen, first);
    return () => window.removeEventListener("keydown", listen, first);
  }, [on, first]);
}

/** Where a press does not close: inside these elements, or inside anything that matches the selector. */
type Inside = string | RefObject<HTMLElement | null> | readonly RefObject<HTMLElement | null>[];

function isInside(target: EventTarget | null, inside: Inside): boolean {
  if (typeof inside === "string") return target instanceof Element && target.closest(inside) !== null;
  const boxes = "current" in inside ? [inside] : inside;
  return target instanceof Node && boxes.some((box) => box.current?.contains(target));
}

/** While `on`, a press outside calls `close`. "pointerdown" also closes when a finger starts to scroll, "mousedown" on a tap only. */
export function usePressOutside(on: boolean, inside: Inside, close: () => void, press: "mousedown" | "pointerdown" | "click" = "mousedown"): void {
  const onPress = useEffectEvent((e: Event) => { if (!isInside(e.target, inside)) close(); });
  useEffect(() => {
    if (!on) return;
    const listen = (e: Event) => onPress(e);
    document.addEventListener(press, listen);
    return () => document.removeEventListener(press, listen);
  }, [on, press]);
}
