"use client";
import s from "./Setup.module.css";

/** A label above its control. */
export function Field({ label, help, children }: { label: string; help?: string; children: React.ReactNode }) {
  return (
    <label className={s.field}>
      <span className={s.fieldLabel}>{label}</span>
      <span className={s.fieldBody}>
        {children}
        {help ? <span className={s.fieldHelp}>{help}</span> : null}
      </span>
    </label>
  );
}
