// The Inbox's Following tab (Paper "KEEP · Inbox list · Following tab"; Kevin, 30 Nov 2026, nextup#1046): the ideas where this person added a step
// that still waits on someone else. One row per idea: how many of its steps are done, the step it waits on and since when, and the latest thing
// said in a step's chat by someone else. Newest first. Pure: the reduced state and the log in, rows out. "Ideas I follow" has no fact yet.
import type { CaseEvent } from "@/features/cases/events";
import type { State } from "@/features/cases/reducer";
import { currentSteps, type CaseStep } from "@/features/cases/steps";

export type FollowingRow = {
  caseId: string; title: string; from: string; fromDept: string;
  done: number; total: number;
  /** The oldest of my steps that waits on someone else, and how many days it has waited. */
  waiting: { step: CaseStep; days: number };
  /** The latest line someone else wrote in a step's chat of this idea. */
  said: { by: string; text: string; day: number } | null;
  /** The day of the idea's latest step event or chat line: the order. */
  updatedDay: number;
};

export function followingOf(state: Pick<State, "cases" | "day">, userId: string | null, log: readonly CaseEvent[]): FollowingRow[] {
  if (userId === null) return [];
  const rows: FollowingRow[] = [];
  for (const c of state.cases) {
    if (!c.steps || c.decided !== null || c.withdrawn !== null) continue; // a hand-built case of an old test may not carry the field
    const steps = currentSteps(c);
    const mine = steps.filter((s) => s.byUserId === userId && s.answer === null && s.toUserId !== null && s.toUserId !== userId).sort((a, b) => a.day - b.day);
    if (mine.length === 0) continue;
    const ids = new Set(steps.map((s) => s.id));
    const chat = log.filter((e) => e.type === "case.commented" && e.target === c.id && typeof e.payload.stepId === "string" && ids.has(e.payload.stepId) && e.actorUserId !== userId);
    const last = chat[chat.length - 1];
    const stepDays = c.history.filter((e) => e.type.startsWith("case.step.")).map((e) => e.day);
    rows.push({
      caseId: c.id, title: c.title, from: c.from, fromDept: c.fromDept,
      done: steps.filter((s) => s.answer !== null && s.answer.answer !== "no").length, total: steps.length,
      waiting: { step: mine[0], days: Math.max(0, state.day - mine[0].day) },
      said: last ? { by: last.actor, text: last.payload.text ?? "", day: last.day } : null,
      updatedDay: Math.max(c.raisedDay, ...stepDays, ...(last ? [last.day] : [])),
    });
  }
  return rows.sort((a, b) => b.updatedDay - a.updatedDay);
}
