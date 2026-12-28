// The idea's conversations beside the one with its desk (Paper "Progress · idea · Messages · switch conversation"; Kevin, 1 Dec 2026): one per
// step that asks someone (its own chat: case.commented with stepId), and one per person someone talked to about the idea (case.commented with
// withUserId) - listed for the two people in it. Facts from the reduced case and the log; the names are what the panel shows.
// Nobody else is sent them: between-two.ts, asked by lib/db/viewer-log.ts and the events endpoint.
import type { EventLog } from "./events";
import { eventsOnTarget } from "./on-target";
import type { ReducedCase } from "./reducer";
import { currentSteps, type CaseStep } from "./steps";

type ConversationLine = { id: string; by: string; byUserId: string | null; text: string; day: number; via?: "teams" };
export type Conversation =
  | { kind: "step"; id: string; step: CaseStep; userId: string; name: string; lines: ConversationLine[] }
  | { kind: "with"; id: string; userId: string; name: string; lines: ConversationLine[] };

const line = (e: EventLog["events"][number]): ConversationLine => ({ id: e.id, by: e.actor, byUserId: e.actorUserId ?? null, text: e.payload.text ?? "", day: e.day, ...(e.via ? { via: e.via } : {}) });

export function conversationsOf(c: ReducedCase, log: EventLog, me: string | null, nameOf: (userId: string) => string | null): Conversation[] {
  const said = eventsOnTarget(log, c.id).filter((e) => e.type === "case.commented" && (e.payload.text ?? "").trim() !== "");
  const steps: Conversation[] = (c.steps ? currentSteps(c) : [])
    .filter((s) => s.kind !== "own" && s.toUserId !== null)
    .map((s) => {
      // For the person the step asks, the conversation is with whoever added it.
      const asked = s.toUserId === me;
      const userId = (asked ? s.byUserId : s.toUserId) ?? "";
      return { kind: "step", id: "step:" + s.id, step: s, userId, name: (asked ? s.by : s.to) || nameOf(userId) || "", lines: said.filter((e) => e.payload.stepId === s.id).map(line) };
    });
  const withs = new Map<string, Conversation & { kind: "with" }>();
  if (me !== null) {
    for (const e of said) {
      const w = e.payload.withUserId;
      if (typeof w !== "string" || e.payload.stepId !== undefined) continue;
      const writerId = e.actorUserId ?? null;
      const other = writerId === me ? w : w === me ? writerId : null;
      if (other === null) continue;
      // The raiser under a handle has an id of their own here (veil/), which the org chart does not know.
      const name = (writerId === other ? e.actor : null) ?? nameOf(other) ?? (other === c.fromUserId ? c.from : "");
      const cur = withs.get(other) ?? { kind: "with", id: "with:" + other, userId: other, name, lines: [] };
      if (!cur.name && name) cur.name = name;
      cur.lines.push(line(e));
      withs.set(other, cur);
    }
  }
  return [...steps, ...withs.values()];
}
