// Conditions approvers put on their yes. They are kept beside the project while the log replays, and join the brief at the end.
import type { ReducedProject } from "./types";

/** The paragraphs approvers added to the brief as conditions, in the order given. */
const conditionsOf = new WeakMap<ReducedProject, string[]>();

/** An approver said yes with conditions: one more paragraph of the project's brief. */
export function addCondition(p: ReducedProject, text: string): void {
  const list = conditionsOf.get(p) ?? [];
  list.push(text);
  conditionsOf.set(p, list);
}

/** The conditions join the brief the lead wrote; the goal's own text stays what it was written as. */
export function joinConditionsToBrief(p: ReducedProject): void {
  const conditions = conditionsOf.get(p) ?? [];
  if (p.goal === null || conditions.length === 0) return;
  p.goal = { ...p.goal, brief: [p.goal.brief, ...conditions].filter(Boolean).join("\n\n") };
}
