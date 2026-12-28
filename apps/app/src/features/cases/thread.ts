// The conversation between whoever raised a case and whoever holds it (the dashboard's chat panel):
// each question and answer, the decision, every hand-over and escalation, and what the two sides
// wrote under it. Facts from the case history and the log, in order; the panel turns them into
// bubbles. Comments from anyone else belong to the feed; new information (rescore) to the case.
// Who is on a side is decided by user id; the names are only what the panel shows.
import type { SeatRow } from "@/features/auth/identity";
import type { EventLog } from "./events";
import type { ReducedCase } from "./reducer";
import { commentsOn } from "./selectors";
import { isVeiled } from "./veil/id";

export type ThreadEntry =
  | { t: "asked" | "answered" | "said"; id: string; by: string; byUserId: string | null; text: string; day: number; via?: "teams" }
  | { t: "decided"; id: string; by: string; byUserId: string | null; answer: "yes" | "no"; reason: string; note: string; day: number }
  | { t: "handed"; id: string; by: string; byUserId: string | null; to: string; why: string; day: number; auto: boolean }
  /** A line between the messages (Paper "Progress · idea · Messages"): a new version of the idea, a step added before the yes. */
  | { t: "revised"; id: string; by: string; byUserId: string | null; version: number; day: number }
  | { t: "step"; id: string; by: string; byUserId: string | null; title: string; to: string; day: number; approval: "funding" | "approval" | null };

export type DeskPerson = { userId: string; name: string };

// Everyone who has held the case, or spoken for the desk on it, once each by user id; the raiser is not among them.
// A seat nobody holds, or a step without an id, names no one.
export function deskPeople(c: ReducedCase, seats: readonly SeatRow[] = []): DeskPerson[] {
  const out: DeskPerson[] = [];
  const add = (userId: string | null | undefined, name: string) => {
    // Somebody under a handle is not named as a holder: the seat already names who holds the desk.
    if (!userId || isVeiled(userId) || userId === c.fromUserId || out.some((p) => p.userId === userId)) return;
    out.push({ userId, name });
  };
  const seat = (id: string | null) => { const s = id === null ? undefined : seats.find((x) => x.id === id); if (s) add(s.userId, s.label); };
  seat(c.assigneeSeatId);
  for (const h of c.handed) { add(h.fromUserId, h.from); seat(h.toSeatId); }
  if (c.escalated) seat(c.escalated.toSeatId);
  for (const e of c.history) if (e.type === "case.asked" || e.type === "case.decided") add(e.actorUserId, e.actor);
  return out;
}

type Placed = [place: number, entry: ThreadEntry];

/** One event of the case's history as a line; null when the panel does not show it. `version` counts the revisions so far. */
function historyLine(c: ReducedCase, e: ReducedCase["history"][number], viaTeams: ReadonlySet<string>, version: () => number): ThreadEntry | null {
  const p = e.payload, base = { id: e.id, by: e.actor, byUserId: e.actorUserId ?? null, day: e.day };
  const via = viaTeams.has(e.id) ? { via: "teams" as const } : {};
  switch (e.type) {
    case "case.revised": return { ...base, t: "revised", version: version() };
    case "case.asked": return { ...base, ...via, t: "asked", text: p.text ?? "" };
    case "case.answered": return { ...base, ...via, t: "answered", text: p.text ?? "" };
    case "case.decided": return { ...base, t: "decided", answer: p.answer ?? "yes", reason: p.reason ?? "", note: p.note ?? "" };
    case "case.handed": return { ...base, t: "handed", to: p.to ?? "", why: p.why ?? "", auto: false };
    case "case.step.added": {
      const st = c.steps?.find((s) => s.id === e.id);
      if (!st) return null;
      return { ...base, t: "step", title: st.title, to: st.to, approval: st.kind !== "approval" ? null : st.amountEur !== null ? "funding" : "approval" };
    }
    default: return null;
  }
}

export function deskThread(c: ReducedCase, log: EventLog, seats: readonly SeatRow[] = []): ThreadEntry[] {
  // [place in the log, the entry] - the log's order breaks ties within a day; seed history comes first.
  const at = new Map(log.events.map((e, i) => [e.id, i]));
  const out: Placed[] = [];
  let version = 1;
  // Lines written from a Teams card say so ("via Teams"): the log keeps where each was written.
  const viaTeams = new Set(log.events.flatMap((e) => (e.via === "teams" ? [e.id] : [])));
  for (const e of c.history) {
    const line = historyLine(c, e, viaTeams, () => ++version);
    if (line) out.push([at.get(e.id) ?? -1, line]);
  }
  if (c.escalated) out.push([Number.MAX_SAFE_INTEGER, { t: "handed", id: "esc-" + c.id, by: c.escalated.from, byUserId: null, to: c.escalated.to, why: "", day: c.escalated.day, auto: true }]);
  const sides = new Set<string>(deskPeople(c, seats).map((p) => p.userId));
  if (c.fromUserId) sides.add(c.fromUserId);
  for (const m of commentsOn(log, c.id)) {
    if (m.rescore || !m.byUserId || !sides.has(m.byUserId)) continue;
    out.push([at.get(m.id) ?? -1, { t: "said", id: m.id, by: m.by, byUserId: m.byUserId, text: m.text, day: m.day, ...(viaTeams.has(m.id) ? { via: "teams" as const } : {}) }]);
  }
  return out.sort(([ia, a], [ib, b]) => a.day - b.day || ia - ib).map(([, e]) => e);
}
