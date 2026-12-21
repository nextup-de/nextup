"use client";
import { useState } from "react";
import { usePanel } from "./usePanel";
import s from "./elements.module.css";

/** Asks before something hard to undo. With `typed`, Confirm stays off until the word is typed exactly. */
export function ConfirmDialog({ title, text, lines, confirmLabel, cancelLabel, danger, typed, onConfirm, onCancel, testId }: {
  title: string; text: string; /** Bullets under the text. */ lines?: string[]; confirmLabel: string; cancelLabel: string; danger?: boolean;
  typed?: { word: string; label: string }; onConfirm: () => void; onCancel: () => void; testId?: string;
}) {
  const panel = usePanel(onCancel);
  const [word, setWord] = useState("");
  const blocked = typed !== undefined && word !== typed.word;
  return (
    <div className={s.scrim} onClick={onCancel}>
      <div ref={panel} tabIndex={-1} className={s.dialog} role="alertdialog" aria-modal="true" aria-label={title} data-testid={testId} onClick={(e) => e.stopPropagation()}>
        <h2 className={s.drawerTitle}>{title}</h2>
        <p className={s.dialogText}>{text}</p>
        {lines && lines.length > 0 ? <ul className={s.dialogLines}>{lines.map((l) => <li key={l}>{l}</li>)}</ul> : null}
        {typed ? (
          <label className={s.typed}>
            {typed.label}
            <input className={s.typedInput} value={word} autoComplete="off" onChange={(e) => setWord(e.target.value)} />
          </label>
        ) : null}
        <div className={s.dialogButtons}>
          <button type="button" className={s.soft} onClick={onCancel}>{cancelLabel}</button>
          <button type="button" className={danger ? s.danger : s.primary} disabled={blocked} onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}
