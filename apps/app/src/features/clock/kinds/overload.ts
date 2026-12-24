// The overload area of the clock: a case on an away holder's seat goes to the seat that answers for it, a desk that carries
// too much tells the seat above at 20 and sends its new cases on at 30, and a desk that is under 20 again clears. Pure: the reduced snapshot and today in,
// a list out; the scheduler writes each Due once (server/scheduler/writers/overload.ts). Roles, not people: every Due names a case or a desk (a role)
// and a seat, never a person, and no Due ranks anything.
import { byClock } from "@/features/clock/actor";
import type { ReducedCase, State } from "@/features/cases/reducer";
import { awayCoverSeat, overflowSeat } from "@/features/overload/away";
import { awayOn } from "@/features/overload/reduce";
import { deskLoads } from "@/features/overload/load";
import { overloadOf } from "@/features/overload/reduce";
import type { AwaySpan, DeskEpisode, DeskLoad } from "@/features/overload/types";
import type { Due, SeatAbove } from "../due";
import { caseDues } from "./case";

/**
 * away: a case on an away holder's seat goes to the seat that answers for it; overflow: a case on a desk at overflow goes to the deputy desk or the appointed
 * cover; overloaded: a desk reached the up or the overflow level; cleared: a desk with an open episode is under up again.
 */
export const OVERLOAD_DUE_KINDS = ["away", "overflow", "overloaded", "cleared"] as const;
export type OverloadDueKind = (typeof OVERLOAD_DUE_KINDS)[number];

/** The overload level a desk reaches: 20 is up, 30 is overflow. */
const LEVEL = { up: 20, overflow: 30 } as const;

/** Away and overflow are events the scheduler writes (case.handed), so they go after every fact, as the case area's hand-overs do. */
export const overloadAfterFacts: (d: Due) => boolean = (d) => d.kind === "away" || d.kind === "overflow";

/** A hand-over the clock already wrote for this case with this reason on or after `from`: only the clock's own events count (a person cannot stop it). */
const handedBefore = (c: ReducedCase, why: "away" | "overflow", from: number): boolean =>
  c.history.some((e) => e.type === "case.handed" && e.payload.why === why && byClock(e) && e.day >= from);

/** One look at the snapshot. `taken`: the cases this run already hands on; every hand-over found here is added to it. */
type Run = { state: State; today: number; above: SeatAbove; taken: Set<string> };

const isOpen = (c: ReducedCase) => c.status === "open" || c.status === "discussion";
const routeIdOf = (c: ReducedCase) => c.route?.id ?? c.routeId ?? null;

/**
 * Everything that falls due for absence and overload, from one snapshot: the loads are counted on it, so a desk that crosses 30 writes its
 * `desk.overloaded` and starts overflowing in the same run, and its counts drop by the cases handed only on the next run. One hand-over per case per run:
 * a case the case area hands in the same run gets none, and away comes before overflow. `[]` outside workdays mode, as every area.
 */
export function overloadDues(state: State, today: number, above: SeatAbove): Due[] {
  if (state.clock.mode !== "workdays") return [];
  const handedByCaseArea = caseDues(state, today, above).filter((d) => d.kind === "handover" || d.kind === "unanswered");
  const run: Run = { state, today, above, taken: new Set(handedByCaseArea.map((d) => d.target)) };
  const away = awayDues(run);
  const facts: Due[] = [];
  const overflow: Due[] = [];
  const episodes = overloadOf(state).desks.filter((d) => d.clearedDay === null);
  for (const load of deskLoads(state, today)) {
    const episode = episodes.find((d) => d.roleId === load.roleId);
    const fact = deskFact(load, episode, today);
    if (fact) facts.push(fact);
    if (sendsCasesOn(load, episode)) overflow.push(...overflowDues(run, load.roleId, episode?.since ?? today));
  }
  return [...facts, ...away, ...overflow];
}

/** The absence that holds today for whoever sits on this seat. */
function awaySpanOf(state: State, seatId: string, today: number): AwaySpan | undefined {
  const userId = state.seats.find((s) => s.id === seatId)?.userId ?? null;
  if (userId === null || !awayOn(state, userId, today)) return undefined;
  const covers = (s: AwaySpan) => s.from <= today && today <= s.to && (s.endedDay === null || s.endedDay > today);
  return overloadOf(state).away.find((s) => s.userId === userId && covers(s));
}

/** A case on an away holder's seat: the seat that answers for it, once per span (the seat's holder is away today and a cover exists). */
function awayDues({ state, today, above, taken }: Run): Due[] {
  const dues: Due[] = [];
  for (const c of state.cases) {
    if (!isOpen(c) || taken.has(c.id) || c.assigneeSeatId === null) continue;
    const span = awaySpanOf(state, c.assigneeSeatId, today);
    if (!span || handedBefore(c, "away", span.from)) continue;
    const cover = awayCoverSeat(state, c.assigneeSeatId, routeIdOf(c), today, above);
    if (cover === null) continue;
    dues.push({ kind: "away", target: c.id, dueDay: today, toRoleHolderId: cover, idemKey: `ovl:away:${c.id}:${span.awayId}` });
    taken.add(c.id);
  }
  return dues;
}

/** One fact when a desk reaches up or overflow and has no open episode at that level, one when an open episode is under up again. */
function deskFact({ roleId, level }: DeskLoad, episode: DeskEpisode | undefined, today: number): Due | null {
  if (level !== "up" && level !== "overflow") {
    return episode ? { kind: "cleared", target: roleId, dueDay: today, idemKey: `ovl:clear:${roleId}:${episode.since}` } : null;
  }
  const reached = LEVEL[level];
  const recorded = episode !== undefined && (level === "up" || episode.level >= LEVEL.overflow);
  if (recorded) return null;
  // The episode is written in this run when there is none: its day is today, so the cases raised today are in it.
  const since = episode?.since ?? today;
  return { kind: "overloaded", target: roleId, dueDay: today, check: reached, idemKey: `ovl:up:${roleId}:${since}:${reached}` };
}

/** New cases overflow while the desk is at overflow, or at up with an appointed cover. */
const sendsCasesOn = ({ level }: DeskLoad, episode: DeskEpisode | undefined): boolean =>
  level === "overflow" || (level === "up" && !!episode?.coverSeatId);

/** The new cases an overloaded desk sends on: those raised on or after the episode's first day that no person ever handed. */
function overflowDues({ state, today, taken }: Run, roleId: string, since: number): Due[] {
  const dues: Due[] = [];
  const seatByRoute = new Map<string | null, string | null>();
  for (const c of state.cases) {
    if (!isOpen(c) || taken.has(c.id) || c.assigneeRoleId !== roleId || c.raisedDay < since) continue;
    if (c.handed.some((h) => h.fromUserId !== null) || handedBefore(c, "overflow", since)) continue;
    const routeId = routeIdOf(c);
    if (!seatByRoute.has(routeId)) seatByRoute.set(routeId, overflowSeat(state, roleId, routeId, today));
    const to = seatByRoute.get(routeId) ?? null;
    if (to === null) continue;
    dues.push({ kind: "overflow", target: c.id, dueDay: today, toRoleHolderId: to, idemKey: `ovl:overflow:${c.id}:${since}` });
    taken.add(c.id);
  }
  return dues;
}
