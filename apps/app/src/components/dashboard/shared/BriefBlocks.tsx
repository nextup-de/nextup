import type { NumberedBlock } from "@/features/ideas/brief";
import { avatarTone } from "@/lib/avatar";
import { faceInitials } from "@/lib/utils/format";
import { BriefBars } from "./BriefBars";
import { BriefFacts } from "./BriefFacts";
import type { BriefStyles } from "./briefStyles";
import { Cites } from "./Cites";

type Props = { srcId: string; barRow: string; upTitle: string; downTitle: string; c: BriefStyles };

/** The reasoning under a score. `srcId`: the list its numbers point at; `barRow`: the class of a row of bars. */
export function BriefBlocks({ blocks, ...rest }: Props & { blocks: readonly NumberedBlock[] }) {
  return blocks.map((b, i) => <Block key={i} b={b} {...rest} />);
}

function Block({ b, srcId, barRow, upTitle, downTitle, c }: Props & { b: NumberedBlock }) {
  const cites = (ns: readonly number[], className = c.cite) => <Cites ns={ns} to={srcId} className={className} />;
  switch (b.t) {
    case "text":
      return <div className={c.section}><span className={c.label}>{b.h}</span><p className={c.para}>{b.p}{cites(b.cites)}</p></div>;
    case "facts":
      return <BriefFacts c={c} rows={b.items.map((f) => ({ k: f.k, v: <>{f.v}{cites(f.cites, c.panelCite)}</> }))} />;
    case "steps":
      return <BriefFacts c={c} rows={b.items.map((s) => ({
        k: s.dur, v: <>{s.label}<span className={c.owner}> · {s.owner}</span>{cites(s.cites, c.panelCite)}</>,
      }))} />;
    case "compare":
      return <BriefBars title={<span className={c.key}>{b.title}{cites(b.cites, c.panelCite)}</span>} rows={b.rows} rowClass={barRow} c={c} />;
    case "quote":
      return (
        <div className={c.section}>
          <span className={c.label}>{b.h}</span>
          <p className={c.quote}>“{b.q}”{cites(b.cites)}</p>
          <div className={c.quoteBy}>
            <span className={c.person}><span className={c.avatar} data-avatar={avatarTone(b.who)}>{faceInitials(b.who)}</span>{b.who}</span>
            <span className={c.role}>{b.role}</span>
          </div>
        </div>
      );
    case "split":
      return (
        <div className={c.split}>
          {[{ h: upTitle, points: b.ups }, { h: downTitle, points: b.downs }].map(({ h, points }) => (
            <div key={h} className={c.side}>
              <span className={c.label}>{h}</span>
              {points.map((u) => <p key={u.t} className={c.para}>{u.t}{cites(u.cites)}</p>)}
            </div>
          ))}
        </div>
      );
  }
}
