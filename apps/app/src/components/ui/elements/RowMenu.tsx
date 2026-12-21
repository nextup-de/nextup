"use client";
import { useRef } from "react";
import s from "./elements.module.css";

export type MenuAction = { label: string; onSelect: () => void; danger?: boolean; disabled?: boolean };

/** The ··· menu of a table row. A destructive action goes last and gets a little room above it. */
export function RowMenu({ label, actions, testId }: { label: string; actions: readonly MenuAction[]; testId?: string }) {
  const box = useRef<HTMLDetailsElement>(null);
  return (
    <details ref={box} className={s.rowMenu} data-testid={testId}>
      <summary aria-label={label}>···</summary>
      <div className={s.menuList} role="menu">
        {actions.map((a) => (
          <button key={a.label} type="button" role="menuitem" className={s.menuItem} data-danger={a.danger ? "" : undefined} disabled={a.disabled}
            onClick={() => { if (box.current) box.current.open = false; a.onSelect(); }}>
            {a.label}
          </button>
        ))}
      </div>
    </details>
  );
}
