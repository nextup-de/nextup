"use client";
// The panel of a modal dialog: what is spoken as the dialog, with its keyboard (dialogKeys.ts). The look, the scrim behind it and
// what a click there does are the caller's.
import { useRef, type FormHTMLAttributes } from "react";
import { useDialogKeys } from "./dialogKeys";

type Props = FormHTMLAttributes<HTMLFormElement> & {
  /** The element it is; a form takes `action` and `onSubmit`. */
  as?: "div" | "section" | "form";
  onEscape: () => void;
  /** Escape closes this one before the page under it hears the key. */
  first?: boolean;
  "data-testid"?: string;
};

export function DialogPanel({ as = "div", onEscape, first, role = "dialog", ...rest }: Props) {
  const panel = useRef<HTMLFormElement>(null);
  useDialogKeys(panel, onEscape, first);
  const Tag = as as "form"; // the attributes are the same on all three; only a form reads its own
  return <Tag ref={panel} tabIndex={-1} role={role} aria-modal="true" {...rest} />;
}
