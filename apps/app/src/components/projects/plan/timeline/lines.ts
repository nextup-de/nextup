// The lines of the Timeline: a group's head, then its steps. The names on the left and the bars on the right draw the same list.
import type { TimelineGroup, TimelineRow, TimelineView } from "@/features/projects/timeline-view";
import type { ReducedProject, Step } from "@/features/projects/types";

export type GroupLine = { kind: "group"; group: TimelineGroup };
export type RowLine = { kind: "row"; row: TimelineRow; step: Step };
export type Line = GroupLine | RowLine;

/** Where the days are on the grid. */
export type DayScale = { dayPx: number; left: (day: number) => number; width: (from: number, to: number) => number };

/** A column is as wide as the scale's unit of days (week, month, quarter); nothing is drawn narrower than a day. */
export function dayScale(view: TimelineView, columnPx: number): DayScale {
  const [first] = view.columns;
  const dayPx = columnPx / (first.end - first.start);
  return {
    dayPx,
    left: (day) => (day - view.from) * dayPx,
    width: (from, to) => Math.max(dayPx, (to - from) * dayPx),
  };
}

export function timelineLines(p: ReducedProject, view: TimelineView): Line[] {
  const steps = new Map(p.steps.map((s) => [s.id, s]));
  return view.groups.flatMap((group): Line[] => {
    const rows = group.rows.flatMap((row): RowLine[] => {
      const step = steps.get(row.stepId);
      return step ? [{ kind: "row", row, step }] : [];
    });
    return group.by === "none" ? rows : [{ kind: "group", group }, ...rows];
  });
}
