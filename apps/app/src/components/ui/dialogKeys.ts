"use client";
// The keyboard inside a modal dialog: Tab stays in it, Escape is the dialog's, and the focus goes back where it came from.
import { useEffect, useEffectEvent, useState, type RefObject } from "react";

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

/** The dialogs that are open, the last one opened on top. Only that one hears the keyboard. */
const open: object[] = [];

/**
 * For a dialog that is mounted while it is open (components/ui/DialogPanel.tsx is one): takes the focus unless a field of its own
 * has it (autoFocus), listens on the document (so Escape works wherever the focus is), and gives the focus back when it goes.
 * `first`: for a dialog over a page that closes on Escape itself; the page does not hear the key. A dialog inside another layer
 * that also closes on Escape handles its keys on its own element instead and uses only keepTabInside (steps/panel/useStepPanel.ts).
 */
export function useDialogKeys(panel: RefObject<HTMLElement | null>, onEscape: (e: KeyboardEvent) => void, first = false): void {
  // Read before the dialog is drawn: a field with autoFocus takes the focus before any effect runs.
  const [before] = useState(() => (typeof document === "undefined" ? null : document.activeElement));
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.key === "Escape") {
      if (first) e.stopImmediatePropagation();
      onEscape(e);
    }
    keepTabInside(e, panel.current);
  });
  useEffect(() => {
    const me = {};
    open.push(me);
    if (!panel.current?.contains(document.activeElement)) panel.current?.focus();
    const listen = (e: KeyboardEvent) => { if (open.at(-1) === me) onKey(e); };
    const at: Pick<Document, "addEventListener" | "removeEventListener"> = first ? window : document;
    at.addEventListener("keydown", listen, first);
    return () => {
      open.splice(open.indexOf(me), 1);
      at.removeEventListener("keydown", listen, first);
      if (before instanceof HTMLElement) before.focus();
    };
  }, [panel, before, first]);
}
