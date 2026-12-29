import type { BriefStyles } from "./briefStyles";

/** Numbers of an idea's brief as bars, between a title and a note. `rowClass`: how wide the labels and the numbers are. */
export function BriefBars({ title, rows, note, rowClass, c }: {
  title: React.ReactNode; rows: readonly { label: string; pct: number; display: string }[]; note?: React.ReactNode; rowClass: string; c: BriefStyles;
}) {
  return (
    <div className={c.bars}>
      {title}
      {rows.map((r) => (
        <div key={r.label} className={rowClass}>
          <span className={c.barLabel}>{r.label}</span>
          <div className={c.track}><div className={c.fill} style={{ width: r.pct + "%" }} /></div>
          <span className={c.barValue}>{r.display}</span>
        </div>
      ))}
      {note}
    </div>
  );
}
