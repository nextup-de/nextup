"use client";
// A table page: the first row is the head; every cell edits in place, and a row is added at the foot.
import { useT } from "@/i18n/client";
import type { PagePart } from "./CustomPageView";
import s from "./CustomPageView.module.css";

export function PageTable({ page, editor, save }: PagePart) {
  const t = useT();
  const cols = Math.max(1, ...page.rows.map((r) => r.length));
  const set = (ri: number, ci: number, v: string) => save({ rows: page.rows.map((r, i) => (i === ri ? Array.from({ length: cols }, (_, c) => (c === ci ? v : r[c] ?? "")) : r)) });
  return (
    <div className={s.tableWrap}>
      <div className={s.table} style={{ "--cols": cols } as React.CSSProperties} role="table" aria-label={page.title}>
        {page.rows.map((r, ri) => (
          <div key={ri} className={s.tr} role="row" data-head={ri === 0}>
            {Array.from({ length: cols }, (_, ci) => (
              <div key={ci} className={s.td} role={ri === 0 ? "columnheader" : "cell"}>
                {editor
                  ? <input className={s.cell} value={r[ci] ?? ""} onChange={(e) => set(ri, ci, e.target.value)} aria-label={t("projects.pgCell", { row: ri + 1, col: ci + 1 })} />
                  : <span className={s.cellText}>{r[ci] ?? ""}</span>}
              </div>
            ))}
          </div>
        ))}
      </div>
      {editor && <button type="button" className={s.quiet} onClick={() => save({ rows: [...page.rows, Array.from({ length: cols }, () => "")] })}>+ {t("projects.pgAddRow")}</button>}
    </div>
  );
}
