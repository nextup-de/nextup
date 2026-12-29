import type { IdeaBrief } from "@/features/ideas/brief";
import type { BriefStyles } from "./briefStyles";

/** What would happen when, side by side. */
export function BriefTimeline({ timeline, c }: { timeline: IdeaBrief["timeline"]; c: BriefStyles }) {
  if (!timeline) return null;
  return (
    <div className={c.section}>
      <span className={c.label}>{timeline.title}</span>
      <div className={c.timeline}>
        {timeline.steps.map((s, i) => (
          <div key={i} className={c.step}>
            <span className={c.stepBar} data-now={s.now ? "true" : undefined} />
            <span className={c.stepWhen}>{s.when}</span>
            <span className={c.stepWhat}>{s.what}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
