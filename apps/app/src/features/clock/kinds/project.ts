// The project area of the clock: what falls due on a project, a project draft included. New project
// kinds and loops go here, never in due.ts.
import type { State } from "@/features/cases/reducer";
import type { CaseEvent, EventPayload } from "@/features/cases/events";
import { CONFIRM_ESCALATE_DAYS, unconfirmedOf } from "@/features/projects/confirm";
import { checkInDayOf, previousCheckInDayOf } from "@/features/projects/rhythm";
import type { ReducedProject } from "@/features/projects/types";
import type { Due, DueKind, SeatAbove } from "../due";
import { hasFact, idemKeyOf, targetSeat } from "./shared";

export const PROJECT_DUE_KINDS = [
  "start", "measure", "confirm", "lead", "invite", "draft", "late", "blocked", "quiet", "stalled", "update", "vacant", "reward",
] as const;
export type ProjectDueKind = (typeof PROJECT_DUE_KINDS)[number];

/** A draft's lead has not answered: a reminder after this many working days ... */
export const LEAD_REMIND_DAYS = 2;
/** ... and after this many the draft goes back to the decider, who becomes the lead. */
export const LEAD_RETURN_DAYS = 4;
/** A person invited to a draft has not answered: a reminder after this many working days ... */
export const INVITE_REMIND_DAYS = 2;
/** ... and after this many the invitation lapses and the lead may invite someone else. */
export const INVITE_LAPSE_DAYS = 5;
/** A draft past its start day went to the seat above: one more reminder to that seat this many working days later. */
export const DRAFT_UP_DAYS = 3;

// A project that keeps moving: working days.
/** A step is late for its lead this many working days after its due day. */
export const LATE_LEAD_DAYS = 2;
/** A running project with no activity for this many working days: a reminder to the lead. */
export const QUIET_DAYS = 5;
/** Still nothing this many working days after the quiet fact: the sponsor's desk. */
export const STALLED_DAYS = 3;
/** No weekly update this many working days after the check-in day: one reminder to the lead. */
export const UPDATE_REMIND_DAYS = 2;
/** Still no lead this many working days after project.lead.vacated. */
export const VACANT_DAYS = 5;
/** A pause lasts at most this many working days. */
export const PAUSE_MAX_DAYS = 20;
/** A started project without a goal date is done by this many working days after its start. */
export const DONE_BY_DEFAULT_DAYS = 30;
// A result that closes properly.
/** A reward still due this many working days after the confirmation that made it due: one reminder to every manager. */
export const REWARD_REMIND_DAYS = 10;

/**
 * Has this cycle's fact been written: a clock.due of that kind and day, with the payload fields in `match` (the ask, the invitation),
 * appended at or after history index `since`.
 */
function hasCycleFact(history: readonly CaseEvent[], kind: DueKind, dueDay: number, match: Partial<EventPayload>, since = 0, check?: number): boolean {
  const fields = Object.keys(match) as (keyof EventPayload)[];
  return history.some((e, i) => {
    if (i < since || e.type !== "clock.due" || e.payload.kind !== kind || e.payload.dueDay !== dueDay) return false;
    if (check !== undefined && e.payload.check !== check) return false;
    return fields.every((k) => e.payload[k] === match[k]) && Boolean(e.payload.lapse) === Boolean(match.lapse);
  });
}

/**
 * Where a draft's current cycle began, read off its history the way the reducer reads it: the event that asked the lead
 * (the yes, or a hand-over that changed the lead), and the index of the latest event that restarted the start window (a hand-over,
 * the lead's answer, a moved start). Facts before `since` belong to an earlier cycle.
 */
function draftCycle(p: ReducedProject): { askId: string | undefined; since: number; sinceId: string | undefined } {
  let lead: string | null = null;
  let askId: string | undefined;
  let sinceId: string | undefined;
  let since = -1;
  let pending = false;
  p.history.forEach((e, i) => {
    const pl = e.payload;
    if (e.type === "case.decided" && pl.answer === "yes" && askId === undefined) {
      askId = e.id;
      sinceId = e.id;
      lead = pl.leadUserId ?? e.actorUserId ?? null;
      pending = pl.draft === true && lead !== null && lead !== (e.actorUserId ?? null);
    } else if (e.type === "project.handed") {
      const to = pl.toUserId ?? null;
      if (to === null || to === lead) return;
      lead = to;
      askId = e.id;
      sinceId = e.id;
      since = i;
      pending = to !== (e.actorUserId ?? null);
    } else if (e.type === "project.lead.answered" && pending && (pl.askId === undefined || pl.askId === askId)) {
      pending = false;
      if (pl.take !== true) lead = p.deciderUserId;
      sinceId = e.id;
      since = i;
    } else if (e.type === "project.start.moved" && !pending) {
      sinceId = e.id;
      since = i;
    }
  });
  return { askId, since, sinceId };
}

/** The lead has not answered. The ask is the latest yes or hand-over on the draft; before the lead takes it there is no start day. */
function leadAnswerDue(p: ReducedProject, askedDay: number, today: number, out: Due[]): void {
  const { askId } = draftCycle(p);
  const key = `clk:lead:${p.id}:${askId ?? "d" + askedDay}`;
  const ask = { userId: p.leadUserId ?? undefined, askId };
  const remind = askedDay + LEAD_REMIND_DAYS;
  const lapse = askedDay + LEAD_RETURN_DAYS;
  if (today >= lapse) {
    out.push({ kind: "lead", target: p.id, dueDay: lapse, lapse: true, ...ask, idemKey: `${key}:lapse` });
  } else if (today >= remind && !hasCycleFact(p.history, "lead", remind, askId === undefined ? {} : { askId })) {
    out.push({ kind: "lead", target: p.id, dueDay: remind, ...ask, idemKey: key });
  }
}

/** Each invitation that is still open: also after the start. The invitation's own event is the cycle. */
function inviteAnswerDues(p: ReducedProject, today: number, out: Due[]): void {
  for (const i of p.invites) {
    if (i.state !== "pending" || i.role === "follower") continue;
    const remind = i.day + INVITE_REMIND_DAYS;
    const lapse = i.day + INVITE_LAPSE_DAYS;
    const key = `clk:invite:${p.id}:${i.id}`;
    const asked = { userId: i.userId, inviteId: i.id };
    if (today >= lapse) {
      out.push({ kind: "invite", target: p.id, dueDay: lapse, lapse: true, ...asked, idemKey: `${key}:lapse` });
    } else if (today >= remind && !hasCycleFact(p.history, "invite", remind, { inviteId: i.id })) {
      out.push({ kind: "invite", target: p.id, dueDay: remind, ...asked, idemKey: key });
    }
  }
}

/**
 * Past its start day and not started: the seat above the lead's seat is told, and again DRAFT_UP_DAYS later. Nothing stops.
 * A moved start, a new lead or the lead's answer is a new cycle: only facts after it count, and the key names it.
 */
function draftStartDues(state: State, p: ReducedProject, startDay: number, today: number, above: SeatAbove, out: Due[]): void {
  const { since, sinceId } = draftCycle(p);
  const cycle = since < 0 ? "" : `:m${sinceId}`;
  const leadRole = state.seats.find((s) => s.userId !== null && s.userId === p.leadUserId)?.roleId ?? null;
  const toRoleHolderId = leadRole === null ? null : above(leadRole, []);
  if (!hasCycleFact(p.history, "draft", startDay, {}, since + 1)) {
    out.push({ kind: "draft", target: p.id, dueDay: startDay, toRoleHolderId, idemKey: idemKeyOf("draft", p.id, startDay) + cycle });
  }
  const up = startDay + DRAFT_UP_DAYS;
  if (today >= up && !hasCycleFact(p.history, "draft", up, {}, since + 1, DRAFT_UP_DAYS)) {
    const idemKey = idemKeyOf("draft", p.id, up, DRAFT_UP_DAYS) + cycle;
    out.push({ kind: "draft", target: p.id, dueDay: up, check: DRAFT_UP_DAYS, toRoleHolderId, idemKey });
  }
}

/**
 * The project draft's clock: the lead's answer, each invitation's answer, the start day.
 * Every fact belongs to one cycle (the ask, the invitation, the start day), so a new ask, a new invitation or a moved
 * start gets its own deadlines; an old fact of another cycle neither stops nor brings forward the new one. A lapse is the
 * answer the scheduler writes as an event (projectAfterFacts puts it behind the facts), a reminder is a fact.
 * Legacy projects (no `draft`) get nothing here.
 */
function draftDue(state: State, today: number, above: SeatAbove, out: Due[]): void {
  for (const p of state.projects) {
    if (!p.draft || p.status === "stopped" || p.status === "recognised") continue;
    const planning = p.status === "planning";
    if (planning && p.leadState === "pending" && p.leadAskedDay !== null) leadAnswerDue(p, p.leadAskedDay, today, out);
    inviteAnswerDues(p, today, out);
    const taken = planning && p.leadState === "taken";
    if (taken && p.startDay !== null && today >= p.startDay) draftStartDues(state, p, p.startDay, today, above, out);
  }
}

/** True for the Dues that go behind every fact: the lapses of a lead and of an invitation (they are events, not facts). */
export const projectAfterFacts = (d: Due): boolean => d.lapse === true;

// ── A project that keeps moving ──

/**
 * The idempotency key of a movement fact (late, blocked, quiet, stalled, update, vacant):
 * `clk:<kind>:<target>:<dueDay>[:<check>][:<stepId>][:<originEventId>]`. Older kinds keep their keys as idemKeyOf makes them.
 */
export const projectIdemKey = (kind: DueKind, target: string, dueDay: number, check?: number, stepId?: string, originEventId?: string): string =>
  idemKeyOf(kind, target, dueDay, check, stepId) + (originEventId === undefined ? "" : `:${originEventId}`);

/**
 * Is this movement fact stored: a clock.due of that kind and day whose check, step and origin event are exactly the ones given
 * (none given: none stored).
 */
export const hasProjectFact = (
  p: Pick<ReducedProject, "history">, kind: DueKind, dueDay: number, check?: number, stepId?: string, originEventId?: string,
): boolean =>
  p.history.some((e) => e.type === "clock.due" && e.payload.kind === kind && e.payload.dueDay === dueDay
    && e.payload.check === check && e.payload.stepId === stepId && e.payload.originEventId === originEventId);

/** A movement fact falls due, unless it is stored already. Its day, check, step and origin event are its identity and make its key. */
function movementDue(p: ReducedProject, kind: DueKind, fact: Omit<Due, "kind" | "target" | "idemKey">, out: Due[]): void {
  const { dueDay, check, stepId, originEventId } = fact;
  if (hasProjectFact(p, kind, dueDay, check, stepId, originEventId)) return;
  out.push({ kind, target: p.id, ...fact, idemKey: projectIdemKey(kind, p.id, dueDay, check, stepId, originEventId) });
}

/** The id of the latest event of this type on the project that satisfies `by`: the occurrence a repeatable fact belongs to. */
const lastEventId = (p: Pick<ReducedProject, "history">, type: CaseEvent["type"], by: (e: CaseEvent) => boolean = () => true): string | undefined =>
  p.history.findLast((e) => e.type === type && by(e))?.id;

/**
 * A running project: started, not done, not stopped. The facts below look at no other. A start before working day 1 is a
 * demo seed's history (a company made from the template carries it): it has no check-in and nobody to remind.
 */
const running = (p: ReducedProject): boolean => p.status === "running" && typeof p.startedDay === "number" && p.startedDay >= 1;

/** Paused on this working day: the pause's last day is still part of it. */
const pausedOn = (p: ReducedProject, today: number): boolean => p.pausedUntil !== null && today <= p.pausedUntil;

/** The seat a project's second-level facts go to: the route owner role's first occupied seat, else the deputy's (the seat rule of the start clock). */
const deskSeat = (state: State, p: ReducedProject): string | null => {
  const route = state.routes.find((r) => r.id === p.routeId) ?? null;
  return targetSeat(state, route, false) ?? targetSeat(state, route, true);
};

/** The lead holds the route's owner role by user id (the reducer's rule): then the deputy's desk is the one above. */
const leadHoldsOwner = (state: State, p: ReducedProject): boolean => {
  const route = state.routes.find((r) => r.id === p.routeId) ?? null;
  const ownerUser = route?.ownerSeatId ? state.seats.find((s) => s.id === route.ownerSeatId)?.userId ?? null : null;
  return p.leadUserId !== null && ownerUser === p.leadUserId;
};

/** The sponsor, when that is someone else than the lead. */
const sponsorAbove = (p: ReducedProject): string | null => (p.sponsorUserId !== p.leadUserId ? p.sponsorUserId : null);

/** The person a reminder to the lead goes to, or null: a vacant lead seat reminds nobody. */
const leadToRemind = (p: ReducedProject): string | null => (p.leadVacatedDay !== null ? null : p.leadUserId);

/** The latest activity, or the day the movement checks went live when that is later. */
const lastActivity = (p: ReducedProject, since: number): number => Math.max(p.lastActivityDay ?? p.startedDay ?? 0, since);
/** The first day after a pause; 0 without one. */
const afterPause = (p: ReducedProject): number => (p.pausedUntil !== null ? p.pausedUntil + 1 : 0);

/** The done-by date the quiet clock watches: the project's own, else the default after its start. */
const doneByOf = (p: ReducedProject): number | null => p.doneBy ?? (p.startedDay !== null ? p.startedDay + DONE_BY_DEFAULT_DAYS : null);

/**
 * The days a project can be quiet on: QUIET_DAYS after the latest activity (or after a pause that ran out; an early resume is an
 * activity of its own), and the day after its done-by date.
 */
function quietDays(p: ReducedProject, since: number): number[] {
  const doneBy = doneByOf(p);
  const silent = Math.max(lastActivity(p, since), afterPause(p)) + QUIET_DAYS;
  return doneBy !== null && doneBy >= since ? [silent, doneBy + 1] : [silent];
}

/** Late steps: the owner (else the lead) the day after the due day, the lead 2 working days later; with no lead only the owner. */
function lateDues(state: State, today: number, since: number, out: Due[]): void {
  for (const p of state.projects) {
    if (!running(p) || pausedOn(p, today)) continue;
    const lead = leadToRemind(p);
    for (const s of p.steps) {
      if (s.column === "done" || s.dueDay === null || s.dueDay < since) continue;
      const owner = s.ownerUserId ?? null;
      const first = s.dueDay + 1;
      const to = owner ?? lead;
      if (to !== null && today >= first) movementDue(p, "late", { dueDay: s.dueDay, stepId: s.id, userId: to }, out);
      const leadToo = owner !== null && lead !== null && owner !== lead;
      if (leadToo && today >= first + LATE_LEAD_DAYS) movementDue(p, "late", { dueDay: s.dueDay, check: 2, stepId: s.id, userId: lead }, out);
    }
  }
}

/** A step on Blocked for blocked_days working days: the lead once per block; the block is the move that put the step there. */
function blockedDues(state: State, today: number, since: number, out: Due[]): void {
  for (const p of state.projects) {
    const lead = leadToRemind(p);
    if (!running(p) || pausedOn(p, today) || lead === null) continue;
    for (const s of p.steps) {
      if (s.column !== "blocked") continue;
      const dueDay = Math.max(s.movedDay, since) + state.rules.blockedDays;
      if (today < dueDay) continue;
      const originEventId = lastEventId(p, "project.step.moved", (e) => e.payload.stepId === s.id && e.payload.to === "blocked");
      movementDue(p, "blocked", { dueDay, stepId: s.id, userId: lead, originEventId }, out);
    }
  }
}

/** Quiet: nothing for QUIET_DAYS working days since the base, and once past the done-by date; a reminder to the lead per such day. */
function quietDues(state: State, today: number, since: number, out: Due[]): void {
  for (const p of state.projects) {
    const lead = leadToRemind(p);
    if (!running(p) || pausedOn(p, today) || lead === null) continue;
    for (const dueDay of quietDays(p, since)) if (today >= dueDay) movementDue(p, "quiet", { dueDay, userId: lead }, out);
  }
}

/**
 * Stalled: STALLED_DAYS after the latest quiet fact, when nothing happened since it - no activity, no moved done-by date, no
 * pause that ended after it. To the sponsor, else to the route owner's seat (the deputy's when the lead holds the owner role).
 */
function stalledDues(state: State, today: number, since: number, out: Due[]): void {
  for (const p of state.projects) {
    if (!running(p) || pausedOn(p, today) || p.leadVacatedDay !== null) continue;
    // The quiet days this project can be on now, newest last; only one that was written (a fact) and that nothing has overtaken counts.
    const overtakenUntil = Math.max(lastActivity(p, since), afterPause(p), ...p.doneByMoves.map((m) => m.day));
    const quiet = quietDays(p, since).filter((q) => overtakenUntil <= q && hasProjectFact(p, "quiet", q));
    if (quiet.length === 0) continue;
    const dueDay = Math.max(...quiet) + STALLED_DAYS;
    if (today < dueDay) continue;
    const sponsor = sponsorAbove(p);
    const route = state.routes.find((r) => r.id === p.routeId) ?? null;
    const to = sponsor !== null ? { userId: sponsor } : { toRoleHolderId: targetSeat(state, route, leadHoldsOwner(state, p)) };
    movementDue(p, "stalled", { dueDay, ...to }, out);
  }
}

/**
 * The weekly update: UPDATE_REMIND_DAYS after a check-in day that has no update, once; also while paused. The week that just ended
 * counts while its reminder day is still ahead of it (a Friday check-in).
 */
function updateDues(state: State, today: number, since: number, out: Due[]): void {
  for (const p of state.projects) {
    const lead = leadToRemind(p);
    if (!running(p) || lead === null) continue;
    const now = checkInDayOf(p, today, state.clock);
    if (now === null) continue;
    const before = previousCheckInDayOf(p, now, state.clock);
    for (const week of before === null ? [now] : [before, now]) {
      const dueDay = week + UPDATE_REMIND_DAYS;
      if (week < since || today < dueDay || p.latestUpdate?.week === week) continue;
      movementDue(p, "update", { dueDay, userId: lead }, out);
    }
  }
}

/**
 * No lead for VACANT_DAYS: one fact per vacancy, the event that emptied the seat being its identity. With a sponsor it goes to the
 * desk's seat, without one to the seat above the desk; a project with no such seat (no route, nobody on the desk or above it) still
 * gets the fact, with no seat, so its inbox item stays and a manager sees it: the diagnostic is the missing `toRoleHolderId`, and a
 * desk assigned later gets the routed fact too.
 */
function vacantDues(state: State, today: number, since: number, above: SeatAbove, out: Due[]): void {
  for (const p of state.projects) {
    if (p.status === "stopped" || p.status === "recognised") continue;
    if (typeof p.leadVacatedDay !== "number" || p.leadVacatedDay < since) continue;
    const dueDay = p.leadVacatedDay + VACANT_DAYS;
    if (today < dueDay) continue;
    const route = state.routes.find((r) => r.id === p.routeId) ?? null;
    const aboveDesk = route?.ownerRoleId ? above(route.ownerRoleId, []) : null;
    const to = sponsorAbove(p) !== null ? deskSeat(state, p) : aboveDesk;
    const originEventId = lastEventId(p, "project.lead.vacated");
    const ofThisVacancy = ({ payload: f }: CaseEvent) => f.kind === "vacant" && f.dueDay === dueDay && f.originEventId === originEventId;
    const stored = p.history.filter((e) => e.type === "clock.due" && ofThisVacancy(e));
    if (to === null ? stored.length > 0 : stored.some((e) => e.payload.toRoleHolderId)) continue;
    const idemKey = projectIdemKey("vacant", p.id, dueDay, undefined, undefined, originEventId) + (to === null ? ":unrouted" : "");
    out.push({ kind: "vacant", target: p.id, dueDay, toRoleHolderId: to, originEventId, idemKey });
  }
}

/**
 * The reward-due episode of a project: the event that made its reward due, the latest result event - a typed one that
 * was confirmed, or a system or imported one that counts at once. A replacement measure, or a result sent back and entered again, is
 * another event and so another episode; the reminder belongs to one episode only.
 */
export const rewardEpisodeOf = (p: Pick<ReducedProject, "history">): string | undefined =>
  p.history.findLast((e) => e.type === "project.measure.confirmed" || e.type === "project.measured")?.id;

/**
 * A reward still due REWARD_REMIND_DAYS working days after it fell due: one fact for the episode, no seat and no user - the
 * recipients are the managers. Nothing for a stopped or recognised project, for a reward that fell due before the movement checks went
 * live, or while the reward is not due (paid, sent back, replaced by a measure that is not confirmed yet): a fact written for an episode
 * that has since ended is not mailed (the audience checks the episode), and the next episode gets its own fact.
 */
function rewardDues(state: State, today: number, since: number, out: Due[]): void {
  for (const p of state.projects) {
    if (p.status === "stopped" || p.status === "recognised") continue;
    if (!p.rewardDue || p.rewardDueDay === null || p.rewardDueDay < since) continue;
    const dueDay = p.rewardDueDay + REWARD_REMIND_DAYS;
    if (today >= dueDay) movementDue(p, "reward", { dueDay, originEventId: rewardEpisodeOf(p) }, out);
  }
}

/** A project not started by its due day, and each open measure check that is late: to the desk, or its deputy when the lead holds it. */
function startAndMeasureDues(state: State, today: number, out: Due[]): void {
  for (const p of state.projects) {
    const route = state.routes.find((r) => r.id === p.routeId) ?? null;
    if (route === null) continue;
    const desk = () => targetSeat(state, route, leadHoldsOwner(state, p));
    // A draft's start is the draft kind, not this one.
    const waitsToStart = !p.draft && p.status === "planning";
    if (waitsToStart && p.dueDay !== null && p.dueDay < today && !hasFact(p.history, "start", p.dueDay)) {
      out.push({ kind: "start", target: p.id, dueDay: p.dueDay, toRoleHolderId: desk(), idemKey: idemKeyOf("start", p.id, p.dueDay) });
    }
    if (p.status !== "measuring") continue;
    for (const { measured, dueDay, check } of p.checks) {
      if (measured || dueDay >= today || hasFact(p.history, "measure", dueDay, check)) continue;
      out.push({ kind: "measure", target: p.id, dueDay, check, toRoleHolderId: desk(), idemKey: idemKeyOf("measure", p.id, dueDay, check) });
    }
  }
}

/**
 * A typed result waits for a second person: when its date has passed, one reminder to who may confirm; CONFIRM_ESCALATE_DAYS later
 * the seat above the deputy's desk is asked, once, and may confirm from then.
 */
function confirmDues(state: State, today: number, above: SeatAbove, out: Due[]): void {
  for (const p of state.projects) {
    const route = state.routes.find((r) => r.id === p.routeId) ?? null;
    const desk = route?.deputyRoleId ?? route?.ownerRoleId ?? null;
    for (const { check, dueDay, measure } of unconfirmedOf(p)) {
      if (dueDay < today && !hasFact(p.history, "confirm", dueDay, check)) {
        out.push({ kind: "confirm", target: p.id, dueDay, check, idemKey: idemKeyOf("confirm", p.id, dueDay, check) });
      }
      const upDay = dueDay + CONFIRM_ESCALATE_DAYS;
      if (desk === null || upDay >= today || hasFact(p.history, "confirm", upDay, check)) continue;
      // Never the lead's own desk or the desk of who typed the number: they cannot be the second person.
      const barred = (userId: string | null) => userId !== null && (userId === p.leadUserId || userId === measure.byUserId);
      const to = above(desk, state.seats.filter((s) => barred(s.userId)).map((s) => s.roleId));
      if (to === null) continue;
      out.push({ kind: "confirm", target: p.id, dueDay: upDay, check, toRoleHolderId: to, idemKey: idemKeyOf("confirm", p.id, upDay, check) });
    }
  }
}

/**
 * Order of the project facts (the overload area takes this over): start, measure, the draft's facts (lead, invite, draft), confirm,
 * then the movement facts late, blocked, quiet, stalled, update, vacant, then the reward. A new kind goes at the end of the list it belongs to, never between.
 */
export function projectDues(state: State, today: number, above: SeatAbove): Due[] {
  const out: Due[] = [];
  startAndMeasureDues(state, today, out);
  draftDue(state, today, above, out);
  confirmDues(state, today, above, out);
  // The movement checks: workdays mode only, from the day they went live on; the demo clock fires nothing.
  if (state.clock.mode === "workdays") {
    const since = state.rules.movSinceDay;
    lateDues(state, today, since, out);
    blockedDues(state, today, since, out);
    quietDues(state, today, since, out);
    stalledDues(state, today, since, out);
    updateDues(state, today, since, out);
    vacantDues(state, today, since, above, out);
    rewardDues(state, today, since, out);
  }
  return out;
}
