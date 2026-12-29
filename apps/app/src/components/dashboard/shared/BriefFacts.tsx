import { Fragment } from "react";
import type { BriefStyles } from "./briefStyles";

/** Labels and their values, one row each. */
export function BriefFacts({ rows, c }: { rows: readonly { k: string; v: React.ReactNode }[]; c: BriefStyles }) {
  return (
    <dl className={c.facts}>
      {rows.map(({ k, v }, i) => <Fragment key={k + i}><dt className={c.key}>{k}</dt><dd className={c.value}>{v}</dd></Fragment>)}
    </dl>
  );
}
