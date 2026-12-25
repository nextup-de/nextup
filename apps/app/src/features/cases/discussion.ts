// The discussion stage and the archive as the pages read them (docs/plans/2026-10-15_idea-to-project.md
// sections 1-2): whom to ask, where the rounds stand, and which list a case belongs in.
// What reads the idea's text and scores is in features/ideas/discussion.ts. Facts in, plain values out - the reducer
// owns the state, the pages build the sentences. Pure: no React, no storage.
import type { Me, SeatRow } from "@/features/auth/identity";
import type { OrgPerson } from "@/features/company/types";
import type { LoopRules } from "@/features/loop/rules";
import type { ReducedCase } from "./reducer";
import type { Comment } from "./selectors";
import { DEFAULT_LOCALE, translate, type Locale, type MessageKey } from "@/i18n";

// ── Whom to invite ────────────────────────────────────────────────────────────────────────────

type InviteWhy = "buddy" | "deputy" | "affected" | "head" | "close";
/** A person to ask: the user id is who, the label is what the sheet shows. */
export type InviteSuggestion = { userId: string; label: string; why: InviteWhy; note: string };

export type InviteInput = {
  /** The seats of the company: only a seat with a user can be invited. */
  seats: readonly SeatRow[];
  /** The org chart, read only to find the head of a department. */
  people: readonly OrgPerson[];
  /** The people the raiser named as Affected, and everyone who said it affects them too (user id where known). */
  affected: readonly { userId: string | null; name: string }[];
  /** Other cases that read like this one, with who raised them. */
  close: readonly { fromUserId: string | null; title: string }[];
  /** The desk holder: never suggested, they are in already. */
  me: Me;
};

const WHY_LINE: Record<InviteWhy, MessageKey> = {
  buddy: "cases.whyBuddy",
  deputy: "cases.whyDeputy",
  affected: "cases.whyAffected",
  head: "cases.whyHead",
  close: "cases.whyClose",
};

/**
 * The people the "Discuss first" sheet offers, each once, in this order: the route's buddy and
 * deputy, the people who said it affects them, the head of the raiser's department, and the people
 * who raised close ideas. Only people in the directory; never the desk holder or the raiser
 * (the raiser is always in). Each is a seat with a user, offered once by user id, never by what it is called.
 */
export function inviteSuggestions(c: Pick<ReducedCase, "route" | "from" | "fromUserId" | "fromDept">, x: InviteInput, locale: Locale = DEFAULT_LOCALE): InviteSuggestion[] {
  const out: InviteSuggestion[] = [];
  const bySort = [...x.seats].sort((a, b) => a.sort - b.sort);
  const add = (userId: string | null | undefined, why: InviteWhy, note = translate(locale, WHY_LINE[why])) => {
    if (!userId || userId === x.me.userId || userId === c.fromUserId || out.some((s) => s.userId === userId)) return;
    const seat = bySort.find((s) => s.userId === userId);
    if (seat) out.push({ userId, label: seat.label, why, note });
  };
  const seatUser = (seatId: string | null | undefined) => (seatId ? x.seats.find((s) => s.id === seatId)?.userId ?? null : null);
  if (c.route) {
    // The buddy is named in the routing rule as text only ("C. Ilg · Ops & Admin"): the seat that carries that label.
    const buddy = c.route.buddy.split(" · ")[0].trim();
    add(buddy ? bySort.find((s) => s.label === buddy)?.userId : null, "buddy");
    add(seatUser(c.route.deputySeatId), "deputy");
  }
  x.affected.forEach((a) => add(a.userId, "affected"));
  const head = headSeatOf(c, x.seats, x.people);
  if (head) add(head.seat.userId, "head", head.role);
  x.close.forEach((k) => add(k.fromUserId, "close", translate(locale, "cases.whyCloseTitled", { title: k.title })));
  return out;
}

/**
 * The seat of the head of the department a case came from, and the role it holds, for the "head"
 * suggestion. The org chart (`people`) says which department and who answers to whom; the answer is
 * a seat, so the caller gets an id to invite by. Null when the department is unknown or the head
 * holds no seat with a user.
 */
function headSeatOf(c: Pick<ReducedCase, "from" | "fromUserId" | "fromDept">, seats: readonly SeatRow[], people: readonly OrgPerson[]): { seat: SeatRow; role: string } | null {
  const head = headOf(c, people, seats);
  if (!head) return null;
  const seat = [...seats].sort((a, b) => a.sort - b.sort).find((s) => s.userId !== null && s.label === head.name);
  return seat ? { seat, role: head.role } : null;
}

/**
 * The head of the department a case came from: the raiser's own department when they are on the
 * directory, otherwise the department named in `fromDept` ("Production, Line 3"). The head is the
 * one in it who reports to nobody in it.
 */
export function headOf(c: Pick<ReducedCase, "from" | "fromUserId" | "fromDept">, people: readonly OrgPerson[], seats: readonly SeatRow[] = []): OrgPerson | null {
  // The raiser's own seat names their place on the org chart; an anonymous raiser holds none, and their fromDept says it.
  const raiserSeat = c.fromUserId ? seats.find((s) => s.userId === c.fromUserId) : undefined;
  const raiser = raiserSeat ? people.find((p) => p.name === raiserSeat.label) : undefined;
  const word = c.fromDept.split(",")[0].trim().toLowerCase();
  const dept = raiser?.dept ?? people.find((p) => p.dept.toLowerCase() === word || p.role.toLowerCase().includes(word))?.dept;
  if (!dept) return null;
  const inDept = people.filter((p) => p.dept === dept);
  return inDept.find((p) => !inDept.some((q) => q.name === p.reportsTo)) ?? null;
}

// ── Where the rounds stand ────────────────────────────────────────────────────────────────────

export type RoundState = {
  round: number; of: number;
  /** The day the next check-in is due (or, once ready, the decision). */
  dueDay: number;
  late: boolean;
  /** Days left until it is due; negative when late. */
  left: number;
  /** This round is the last one the rules allow: going on needs a manager. */
  last: boolean;
  ready: boolean;
};

export function roundState(c: Pick<ReducedCase, "discussion" | "dueDay" | "overdue">, rules: Pick<LoopRules, "discussMaxRounds">, day: number): RoundState | null {
  const d = c.discussion;
  if (!d) return null;
  return {
    round: Math.max(1, d.round), of: rules.discussMaxRounds, dueDay: c.dueDay, late: c.overdue, left: c.dueDay - day,
    last: d.rounds.length + 1 >= rules.discussMaxRounds, ready: d.ready,
  };
}

/** Invited to a discussion that is still running (and so asked for their view), by user id. */
export const invitedTo = (c: Pick<ReducedCase, "status" | "discussion">, me: Me): boolean =>
  me.userId !== null && c.status === "discussion" && !!c.discussion && c.discussion.invitedUserIds.includes(me.userId) && !c.discussion.declinedUserIds.includes(me.userId);

/**
 * The invitees (user ids) who have not given their view yet: neither a comment since the round began - the last check-in,
 * else the start of the discussion - nor a "not for me". The check-in lists them; nobody is escalated.
 */
export function noViewYet(c: Pick<ReducedCase, "discussion">, comments: readonly Pick<Comment, "byUserId" | "day">[]): string[] {
  const d = c.discussion;
  if (!d) return [];
  const since = d.rounds.length ? d.rounds[d.rounds.length - 1].day : d.startedDay;
  const said = new Set(comments.filter((m) => m.day >= since).flatMap((m) => (m.byUserId ? [m.byUserId] : [])));
  return d.invitedUserIds.filter((u) => !said.has(u) && !d.declinedUserIds.includes(u));
}

// ── Open lists and the archive ────────────────────────────────────────────────────────────────

/** Still moving: open, in a discussion, or waiting on an answer. The open lists show these by default. */
const isLive = (c: Pick<ReducedCase, "open" | "status">) => c.open || c.status === "asked";

export type ArchiveOutcome = "project" | "declined";
export const archiveLabel = (outcome: ArchiveOutcome, locale: Locale = DEFAULT_LOCALE): string =>
  translate(locale, outcome === "project" ? "cases.archiveProject" : "cases.archiveDeclined");

/**
 * Where an idea went once it left the open lists: a no is declined, every yes became work - a project,
 * or for old seed history a build. Null while it is still live.
 */
export function archiveOf(c: Pick<ReducedCase, "decided" | "open" | "status">): ArchiveOutcome | null {
  if (isLive(c)) return null;
  return c.decided?.answer === "no" ? "declined" : "project";
}

export type ListView = "open" | "archive";
export type ArchiveFilter = "all" | ArchiveOutcome;
/** The open lists show live cases; the archive the rest, by outcome. */
export const inView = (outcome: ArchiveOutcome | null, view: ListView, filter: ArchiveFilter = "all") =>
  view === "open" ? outcome === null : outcome !== null && (filter === "all" || filter === outcome);

/** One status menu above a list: still open, or where it went. */
export type ListStatus = "open" | ArchiveOutcome;
export const LIST_STATUSES: readonly ListStatus[] = ["open", "project", "declined"];
export const inStatus = (outcome: ArchiveOutcome | null, status: ListStatus) => (status === "open" ? outcome === null : outcome === status);
