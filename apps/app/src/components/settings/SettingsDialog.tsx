"use client";
// A question or a drawer over a settings page. Escape, a click beside it and its own buttons close it; Tab stays in it.
import type { ComponentProps } from "react";
import { DialogPanel } from "@/components/ui/DialogPanel";
import s from "./settings.module.css";

type Props = Omit<ComponentProps<typeof DialogPanel>, "onEscape" | "className"> & {
  onClose: () => void;
  /** From the right, at full height, instead of in the middle. */
  drawer?: boolean;
  /** A click beside it does nothing: it has to be answered. */
  keepOpen?: boolean;
};

export function SettingsDialog({ onClose, drawer, keepOpen, ...panel }: Props) {
  return (
    <div className={s.scrim} onClick={keepOpen ? undefined : onClose}>
      <DialogPanel className={drawer ? s.drawer : s.dialog} onEscape={onClose} onClick={(e) => e.stopPropagation()} {...panel} />
    </div>
  );
}
