// Selectors over the reduced state.
// A case is one object seen from three sides: `from` = whose "My cases", `assignee` = whose
// inbox (a hand-over changes it), an escalation puts it on a second desk too.
import { holdsRole, type Me } from "@/features/auth/identity";
import type { SeatRow } from "@/features/auth/identity";
import type { NoticeChannel } from "./notice";
import { byNotice } from "@/lib/utils/notice-actor";
import type { CaseEvent, EventLog } from "./events";
import { eventsOnTarget } from "./on-target";
import type { ReducedCase, State } from "./reducer";
import { isVeiled } from "./veil/id";

// By id: a case sits on one seat; everyone who holds that seat's role (or the escalated-to role) has it.
export const onDeskOf = (c: ReducedCase, me: Me): boolean => holdsRole(me, c.assigneeRoleId) || holdsRole(me, c.escalated?.toRoleId ?? null);
export const inboxOf = (state: State, me: Me) => state.cases.filter((c) => onDeskOf(c, me) && c.open);
export const mineOf = (state: State, me: Me) => state.cases.filter((c) => me.userId !== null && c.fromUserId === me.userId);

export const deskOf = (state: State, me: Me) => state.cases.filter((c) => onDeskOf(c, me) && (c.open || c.status === "asked"));

// The seats that hold an open or asked case (or its escalation), in the order the seats are listed.
export function deskSeats(state: State): SeatRow[] {
  const held = new Set<string>();
  state.cases.forEach((c) => {
    if (!(c.open || c.status === "asked")) return;
    if (c.assigneeSeatId) held.add(c.assigneeSeatId);
    if (c.escalated?.toSeatId) held.add(c.escalated.toSeatId);
  });
  return state.seats.filter((s) => held.has(s.id));
}

// Session-created cases as seed rows (with their history as seedEvents), for pasting into seed.ts.
export function exportSnippet(state: State): string {
  const rows = state.cases.filter((c) => !c.seed).map((c) => {
    const raised = c.history.find((e) => e.type === "case.raised");
    const row: Record<string, unknown> = {
      id: c.id, title: c.title, body: c.body, from: c.from, fromDept: c.fromDept, routeId: c.routeId,
      assignee: c.handed.length && raised ? raised.payload.assignee : c.assignee,
      raisedDay: c.raisedDay - state.day, reason: c.reason, upside: c.upside,
    };
    const evs = c.history.filter((e) => e.type !== "case.raised").map((e) => ({ type: e.type, day: e.day - state.day, actor: e.actor, payload: e.payload }));
    if (evs.length) row.seedEvents = evs;
    return "  " + JSON.stringify(row).replace(/"(\w+)":/g, "$1: ").replace(/,/g, ", ");
  });
  return rows.length ? "// paste into CASES in src/features/demo/seed.ts\n" + rows.join(",\n") + "," : "";
}

// Read straight from the log - these events do not change a case's state, so the reducer leaves
// them alone; they are facts about who stands behind a case and what was said under it.
export type Affected = { name: string; userId: string | null; day: number; why?: string };
/** `notice`: on the raise notice's note (by system:mail), the channel that carried it; null on any other comment. */
export type Comment = { id: string; by: string; byUserId?: string | null; text: string; day: number; rescore: boolean; notice?: NoticeChannel | null };

/** How far this person has read each of an idea's conversations (case.chat.seen; Kevin, 4 Dec 2026): conversation id → the id of the last line read. */
export function chatsSeen(log: { readonly events: readonly CaseEvent[] }, caseId: string, userId: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (userId === null) return out;
  for (const e of eventsOnTarget(log, caseId)) {
    if (e.type !== "case.chat.seen" || (e.actorUserId ?? null) !== userId) continue;
    const { chat, upTo } = e.payload;
    if (typeof chat === "string" && typeof upTo === "string") out[chat] = upTo;
  }
  return out;
}

/** The ideas this person follows (case.followed, not taken back by case.unfollowed; Kevin, 1 Dec 2026), in the order they followed them. */
export function followedBy(log: { readonly events: readonly CaseEvent[] }, userId: string | null): string[] {
  if (userId === null) return [];
  const out: string[] = [];
  for (const e of log.events) {
    if (e.actorUserId !== userId || e.target === null) continue;
    if (e.type === "case.followed" && !out.includes(e.target)) out.push(e.target);
    if (e.type === "case.unfollowed") { const i = out.indexOf(e.target); if (i >= 0) out.splice(i, 1); }
  }
  return out;
}

/** One person: the same id, or the same handle where each idea shows an id of its own (veil.ts). */
const samePerson = (a: Affected, b: Affected): boolean => a.userId === b.userId || (isVeiled(a.userId) && isVeiled(b.userId) && a.name === b.name);

type MergedIn = { id: string; userId: string | null; day: number };
type MergedRaiser = MergedIn & { name: string };

/** Who said a case affects them too and did not take it back. */
function saidAffected(log: EventLog, caseId: string): Affected[] {
  const out: Affected[] = [];
  for (const e of eventsOnTarget(log, caseId)) {
    const uid = e.actorUserId ?? null;
    // By user id; an event without one is its own entry and can never be withdrawn.
    if (e.type === "case.affected" && (uid === null || !out.some((a) => a.userId === uid))) {
      out.push({ name: e.actor, userId: uid, day: e.day, why: e.payload.why?.trim() || undefined });
    }
    if (e.type === "case.unaffected" && uid !== null) { const i = out.findIndex((a) => a.userId === uid); if (i >= 0) out.splice(i, 1); }
  }
  return out;
}

const raiseOf = (log: EventLog, caseId: string): CaseEvent | undefined => eventsOnTarget(log, caseId).find((e) => e.type === "case.raised");

/** The merges of a log by the case merged into, read once per log (on-target.ts says why that holds). */
const mergesOf = new WeakMap<EventLog["events"], ReadonlyMap<string, readonly MergedRaiser[]>>();

/** The raisers of the cases merged into this one, read from the log: a merge counts when its case was still undecided, not withdrawn and not merged before. */
function mergedRaisers(log: EventLog, caseId: string): readonly MergedRaiser[] {
  const known = mergesOf.get(log.events);
  if (known) return known.get(caseId) ?? [];
  const into = new Map<string, MergedRaiser[]>();
  const closed = new Set<string>();
  for (const e of log.events) {
    if (e.type === "case.decided" || e.type === "case.withdrawn") { if (e.target) closed.add(e.target); continue; }
    const mergedId = e.target;
    const destId = e.payload.into;
    if (e.type !== "case.merged" || typeof destId !== "string" || !mergedId || mergedId === destId || closed.has(mergedId)) continue;
    const merged = into.get(destId) ?? [];
    const raised = raiseOf(log, mergedId);
    // A case is merged into another one once.
    if (!raised || merged.some((m) => m.id === mergedId)) continue;
    into.set(destId, [...merged, { id: mergedId, userId: raised.actorUserId ?? null, name: raised.actor, day: e.day }]);
  }
  mergesOf.set(log.events, into);
  return into.get(caseId) ?? [];
}

/**
 * Everyone who stands behind a case: who said it affects them too, and the raisers of the cases merged into it, once per user id,
 * with the day they said it or the case was merged. `mergedIn` is the reducer's own list when the caller has it; without it the
 * merges are read from the log.
 */
export function affectedOn(log: EventLog, caseId: string, mergedIn?: readonly MergedIn[]): Affected[] {
  const out = saidAffected(log, caseId);
  const raiserOf = (id: string) => raiseOf(log, id)?.actor ?? "";
  const merged = mergedIn?.map((m) => ({ ...m, name: raiserOf(m.id) })) ?? mergedRaisers(log, caseId);
  for (const { name, userId, day } of merged) if (userId !== null && !out.some((a) => samePerson(a, { name, userId, day }))) out.push({ name, userId, day });
  return out;
}

/** The idea's comments for everyone: a step's chat and a conversation with one person (case.commented stepId / withUserId) are not among them. */
export const commentsOn = (log: EventLog, caseId: string): Comment[] =>
  eventsOnTarget(log, caseId)
    .filter((e) => e.type === "case.commented" && e.payload.stepId === undefined && e.payload.withUserId === undefined)
    .map((e) => ({
      id: e.id, by: e.actor, byUserId: e.actorUserId ?? null, text: e.payload.text ?? "", day: e.day, rescore: !!e.payload.rescore,
      notice: byNotice(e) ? (e.payload.channel === "teams" ? "teams" : "mail") : null,
    }));

// New information posted since the case was raised - each one re-evaluates the score (scoring: `updates`).
export const rescoresOn = (log: EventLog, caseId: string): Comment[] => commentsOn(log, caseId).filter((m) => m.rescore);
