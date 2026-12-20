"use client";
import { useDemo } from "@/components/dashboard/DemoProvider";
import base from "./InputSheet.module.css";

/**
 * A sheet (DESIGN_RULES §9): the move is its heading ("Yes, do it"), with no kicker over it and not the item's title again (the
 * item is right behind it); `sub` is one line of fact when the move needs one. `heading` overrides the move's name, for the
 * line after a move ("P-5 is open as a draft").
 */
export function Frame({ label, heading, sub, children, actions }: { label: string; heading?: string; sub?: string; children?: React.ReactNode; actions: React.ReactNode }) {
  const { closeSheet } = useDemo();
  return (
    <>
      <div className={base.backdrop} onClick={closeSheet} />
      <div className={base.sheet} role="dialog" aria-modal="true" aria-label={label}>
        <h2 className={base.title}>{heading ?? label}</h2>
        {sub ? <div className={base.sub}>{sub}</div> : null}
        {children}
        <div className={base.actions}>{actions}</div>
      </div>
    </>
  );
}
