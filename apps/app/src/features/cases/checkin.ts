// What the app sends the brain after a decision to discuss (services/brain, brain/plan.py) and what it keeps of the answer: the
// draft of a discussion's check-in. Pure - server/brain.ts posts it, redacted like every model call. The answer is only a
// proposal: the desk holder edits the check-in, nobody's number comes from the model.
import type { ReducedCase } from "./reducer";
import type { EventLog } from "./events";
import { commentsOn } from "./selectors";
import { ellipsize } from "@/lib/utils/text";

export type CheckinRequest = {
  company: string; idea: { title: string; body: string }; missing: string;
  said: { who: string; text: string }[]; weak: string[]; round: number;
};
export type CheckinProposal = { next: "round" | "decide"; open: string[]; note: string; version: string };

/**
 * What was said in the round under way: the comments since the last check-in (or since the discussion
 * started), each with a role instead of a name - the author is "the author", someone in the org chart
 * their role, anyone else "a colleague".
 */
export function roundSaid(c: ReducedCase, log: EventLog, roleOf: (name: string) => string | null): { who: string; text: string }[] {
  const d = c.discussion;
  if (!d) return [];
  const since = d.rounds.length ? d.rounds[d.rounds.length - 1].day : d.startedDay;
  return commentsOn(log, c.id)
    .filter((m) => m.day >= since && !m.by.startsWith("system:"))
    .slice(-30)
    .map((m) => ({ who: m.byUserId !== null && m.byUserId === c.fromUserId ? "the author" : roleOf(m.by) ?? "a colleague", text: ellipsize(m.text, 2000) }));
}

export function checkinRequest(company: string, c: ReducedCase, said: { who: string; text: string }[], weak: readonly string[]): CheckinRequest {
  return {
    company: ellipsize(company, 120),
    idea: { title: ellipsize(c.title.trim(), 300), body: ellipsize(c.body.trim(), 5000) },
    missing: ellipsize(c.discussion?.missing ?? "", 500),
    said,
    weak: weak.slice(0, 10).map((w) => ellipsize(w, 200)),
    round: Math.min(20, Math.max(1, c.discussion?.round ?? 1)),
  };
}
