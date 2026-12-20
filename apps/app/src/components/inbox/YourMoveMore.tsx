"use client";
import { Fragment, useEffect, useId, useRef, useState } from "react";
import { useT } from "@/i18n/client";
import type { Move } from "./YourMove";
import styles from "./YourMove.module.css";

/** The other moves, behind one quiet "More". Closes on a pick, a click outside and Escape. A move with a `sub` shows it under its name, and a
 *  line parts those from the plain ones after them (copy link): Paper "Inbox · ⋯ more menu". */
export function YourMoveMore({ moves }: { moves: readonly Move[] }) {
  const t = useT();
  const id = useId();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!(e.target instanceof Node && box.current?.contains(e.target))) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopImmediatePropagation(); setOpen(false); } };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey, true);
    return () => { document.removeEventListener("mousedown", onDown); window.removeEventListener("keydown", onKey, true); };
  }, [open]);
  return (
    <div className={styles.more} ref={box}>
      <button type="button" className={styles.moreBtn} aria-expanded={open} aria-haspopup="menu" aria-controls={id} onClick={() => setOpen((v) => !v)}>{t("inbox.more")}</button>
      {open ? (
        <div className={styles.menu} role="menu" id={id} data-subs={moves.some((m) => m.sub) ? "true" : undefined}>
          {moves.map((m, i) => (
            <Fragment key={m.key}>
              {i > 0 && !m.sub && moves[i - 1].sub ? <span className={styles.menuLine} role="separator" /> : null}
              <button type="button" role="menuitem" className={styles.item} data-sub={m.sub ? "true" : undefined} data-danger={m.danger ? "true" : undefined} disabled={m.disabled} data-testid={m.testId} onClick={() => { setOpen(false); m.onSelect(); }}>
                {m.sub ? <><span className={styles.itemName}>{m.label}</span><span className={styles.itemSub}>{m.sub}</span></> : m.label}
              </button>
            </Fragment>
          ))}
        </div>
      ) : null}
    </div>
  );
}
