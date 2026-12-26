import type { IdeaBrief } from "@/features/ideas/brief";
import type { BriefListStyles } from "./briefListStyles";

type Similar = IdeaBrief["similar"][number];

/** The similar ideas of an idea's brief. Each screen brings its own classes (`c`); `note` adds a line under an idea. */
export function BriefSimilar({ title, ideas, matchText, note, c }: {
  title: string; ideas: readonly Similar[]; matchText: (pct: number) => string; note?: (idea: Similar) => React.ReactNode; c: BriefListStyles;
}) {
  if (ideas.length === 0) return null;
  return (
    <div className={c.section}>
      <span className={c.label}>{title}</span>
      <ul className={c.list}>
        {ideas.map((m) => (
          <li key={m.title} className={c.row}>
            <span className={c.main}><span className={c.title}>{m.title}</span><span className={c.sub}>{m.where}</span>{note?.(m)}</span>
            <span className={c.end}><span className={c.status}>{m.status}</span>{m.match != null && <span>{matchText(m.match)}</span>}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
