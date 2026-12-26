"use client";
import { useEffect, useState } from "react";
import { useT } from "@/i18n/client";
import type { Moves } from "./YourMove";
import styles from "./YourMove.module.css";

/** The phone's bar and its sheet: the filled move (off with the card's reason beside it in the stage line), and More with every other move. */
export function YourMovePhoneBar({ moves }: { moves: Moves }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const rest = [...moves.quiet, ...moves.more].sort((a, b) => Number(a.danger ?? false) - Number(b.danger ?? false)); // a danger move (Reject) last, as Paper has it
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  return (
    <>
      <div className={styles.barSpace} aria-hidden="true" />
      <div className={styles.phoneBar} data-testid="your-move-bar" data-bottom-bar="">
        {moves.primary && <button type="button" className="nh-btn nh-btn-primary" disabled={moves.primary.disabled} onClick={moves.primary.onSelect}>{moves.primary.label}</button>}
        {rest.length > 0 && <button type="button" className={`nh-btn nh-btn-ghost ${styles.barMore}`} aria-expanded={open} onClick={() => setOpen(true)} data-testid="your-move-bar-more">{t("inbox.more")}</button>}
      </div>
      {open && (
        <>
          <div className={styles.sheetBack} onClick={() => setOpen(false)} />
          <div className={styles.sheet} role="dialog" aria-modal="true" aria-label={t("inbox.more")}>
            <span className={styles.grip} aria-hidden="true" />
            {rest.map((m) => (
              <button key={m.key} type="button" className={styles.sheetItem} data-danger={m.danger ? "true" : undefined} disabled={m.disabled} onClick={() => { setOpen(false); m.onSelect(); }}>
                <span className={styles.sheetLabel}>{m.label}</span>
                {m.sub && <span className={styles.sheetSub}>{m.sub}</span>}
              </button>
            ))}
            <button type="button" className={`nh-btn nh-btn-ghost ${styles.sheetCancel}`} onClick={() => setOpen(false)}>{t("common.cancel")}</button>
          </div>
        </>
      )}
    </>
  );
}
