"use client";
import s from "./Setup.module.css";

/** The button top right of a step's card that opens its add drawer. */
export function AddButton({ label, onClick, testId }: { label: string; onClick: () => void; testId: string }) {
  return <button type="button" className={s.secondary} onClick={onClick} data-testid={testId}>+ {label}</button>;
}
