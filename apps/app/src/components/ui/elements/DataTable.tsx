import s from "./elements.module.css";

export type Column<Row> = {
  key: string;
  header: string;
  render: (row: Row) => React.ReactNode;
  /** A CSS grid track, `minmax(0, 1fr)` when left out. */
  width?: string;
  sort?: "ascending" | "descending";
};

export type Paging = { line: string; prevLabel: string; nextLabel: string; onPrev?: () => void; onNext?: () => void };

/** Rows on desktop, one small card per row on a phone with the column's name beside each value. */
export function DataTable<Row>({ columns, rows, rowKey, empty, paging, testId }: {
  columns: readonly Column<Row>[];
  rows: readonly Row[];
  rowKey: (row: Row) => string;
  empty: string;
  paging?: Paging;
  testId?: string;
}) {
  const cols = { "--cols": columns.map((c) => c.width ?? "minmax(0, 1fr)").join(" ") } as React.CSSProperties;
  return (
    <div className={s.table} style={cols} data-testid={testId} role="table">
      <div className={s.tableHead} role="row">
        {columns.map((c) => <div key={c.key} role="columnheader" aria-sort={c.sort ?? "none"}>{c.header}</div>)}
      </div>
      {rows.length === 0 ? <p className={s.tableEmpty}>{empty}</p> : null}
      {rows.map((row) => (
        <div key={rowKey(row)} className={s.tableRow} role="row">
          {columns.map((c) => (
            <div key={c.key} className={s.cell} role="cell">
              {c.header ? <span className={s.cellLabel}>{c.header}</span> : null}
              <div>{c.render(row)}</div>
            </div>
          ))}
        </div>
      ))}
      {paging ? (
        <div className={s.paging}>
          <span>{paging.line}</span>
          <span className={s.pagingButtons}>
            <button type="button" className={s.pageButton} aria-label={paging.prevLabel} disabled={!paging.onPrev} onClick={paging.onPrev}>‹</button>
            <button type="button" className={s.pageButton} aria-label={paging.nextLabel} disabled={!paging.onNext} onClick={paging.onNext}>›</button>
          </span>
        </div>
      ) : null}
    </div>
  );
}
