"use client";
// The keyboard inside a modal dialog: Tab stays in it, Escape is the dialog's, and the focus goes back where it came from.
import { useEffect, useRef, type RefObject } from "react";

/** What Tab stops at in a dialog. */
const FOCUSABLE = [
  "button:not(:disabled)", "a[href]", "input:not(:disabled)", "textarea:not(:disabled)", "select:not(:disabled)", '[tabindex="0"]',
].join(", ");

type TabKey = Pick<KeyboardEvent, "key" | "shiftKey" | "preventDefault">;

/** Tab past the last control goes to the first one, Shift+Tab before the first (or from the dialog itself) to the last. */
export function keepTabInside(e: TabKey, panel: HTMLElement | null): void {
  if (e.key !== "Tab" || !panel) return;
  const controls = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)];
  const first = controls[0], last = controls.at(-1);
  const at = document.activeElement;
  const wrapTo = e.shiftKey ? (at === first || at === panel ? last : null) : at === last ? first : null;
  if (wrapTo === null) return;
  e.preventDefault();
  wrapTo?.focus();
}

/**
 * For a dialog that is mounted while it is open: takes the focus, listens on the document (so Escape works wherever the
 * focus is), and gives the focus back when it goes. A dialog inside another layer that also closes on Escape handles its
 * keys on its own element instead and uses only keepTabInside (steps/panel/useStepPanel.ts).
 */
export function useDialogKeys(panel: RefObject<HTMLElement | null>, onEscape: (e: KeyboardEvent) => void): void {
  const escape = useRef(onEscape);
  useEffect(() => { escape.current = onEscape; });
  useEffect(() => {
    const before = document.activeElement;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") escape.current(e);
      keepTabInside(e, panel.current);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (before instanceof HTMLElement) before.focus();
    };
  }, [panel]);
}
