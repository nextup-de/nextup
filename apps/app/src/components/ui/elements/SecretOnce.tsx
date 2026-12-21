"use client";
import { useState } from "react";
import s from "./elements.module.css";

/** A secret right after it was made. Nothing shows it again, so the note says to store it now. */
export function SecretOnce({ value, note, copyLabel, copiedLabel, testId }: { value: string; note: string; copyLabel: string; copiedLabel: string; testId?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div className={s.secret} data-testid={testId}>
      <div className={s.secretRow}>
        <code className={s.secretValue}>{value}</code>
        <button type="button" className={s.primary} onClick={copy}>{copied ? copiedLabel : copyLabel}</button>
      </div>
      <p className={s.secretNote}>{note}</p>
    </div>
  );
}
