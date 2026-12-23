// The project half of reduce(seed, log) (features/cases/reducer.ts calls into this). A project
// opens with the case.decided yes that names it, and changes only through project.* events.
// Pure like the case reducer: state in, state out, nothing stored.
import type { CaseEvent, EventPayload } from "@/features/cases/events";
import type { LoopRules } from "@/features/loop/rules";
import { PROJECT_HANDLERS } from "./handlers";
import { applyPageEvent } from "./handlers/pages";
import { factsOf } from "./handlers/shared";
import type { ReducedProject, SeedProject } from "./types";

export { untouchedStepOf } from "./handlers/requests";

/**
 * A new draft waits for the last approval: no start day, no draft escalation and no start until it is answered.
 * A project the run did not open is left alone.
 */
export function setWaitingForApproval(p: ReducedProject, waiting: boolean): void {
  p.waitsForApproval = waiting;
}

/**
 * The run's last yes decided the case on day `d`: the draft no longer waits, and its start day counts from the later of
 * the lead taking it and this day.
 */
export function approvalGiven(p: ReducedProject, d: number): void {
  p.waitsForApproval = false;
  p.approvalsPendingSince = Math.max(p.approvalsPendingSince ?? d, d);
}

export type ProjectBook = { byId: Record<string, ReducedProject>; order: string[] };

export const newBook = (): ProjectBook => ({ byId: {}, order: [] });

/** What a project knows from the event that opened it; everything else starts empty. */
type Opening = Pick<ReducedProject,
  | "title" | "sources" | "authors" | "routeId" | "lead" | "members" | "leadUserId" | "memberUserIds" | "authorUserIds"
  | "openedDay" | "openedBy" | "seed">;

function fresh(book: ProjectBook, id: string, p: Opening): ReducedProject {
  const project: ReducedProject = {
    id, number: 0, ...p,
    startedDay: null, doneDay: null, doneNote: "", stopped: null, baseline: null,
    steps: [], links: [], sync: null, measures: [], checks: [], verdict: null, reward: null, claimed: null,
    status: "planning", closed: false, rewardDue: false, dueDay: null, overdue: false, escalated: null, history: [],
    draft: false, leadState: "taken", leadAskedDay: null, template: null, invites: [], sponsorUserId: null, followerUserIds: [],
    goal: null, startDay: null, approvalsPendingSince: null, raiserNote: "", deciderUserId: null,
    doneBy: null, doneByMoves: [], pausedUntil: null, pauseWhy: "", lastActivityDay: null,
    checkInWeekday: null, howWeWorkNote: "", leadVacatedDay: null, latestUpdate: null,
    rewardDueDay: null, helpAsks: [], pages: null, milestones: [], forms: [], requests: [], removed: [], merges: {},
  };
  book.byId[id] = project;
  book.order.push(id);
  return project;
}

/** A project from the company's seed (demo data); its history arrives as seed events. */
export function seedProject(book: ProjectBook, row: SeedProject): void {
  if (book.byId[row.id]) return;
  fresh(book, row.id, {
    title: row.title, sources: row.sources.slice(), authors: row.authors.slice(), routeId: row.routeId ?? null,
    lead: row.lead, members: (row.members ?? []).filter((m) => m !== row.lead),
    leadUserId: row.leadUserId ?? null,
    memberUserIds: (row.memberUserIds ?? []).filter((u) => u !== (row.leadUserId ?? null)),
    authorUserIds: (row.authorUserIds ?? []).slice(),
    openedDay: row.openedDay, openedBy: row.openedBy, seed: true,
  });
}

/** The case a yes came from, as the project needs it. */
export type Source = { id: string; from: string; fromUserId?: string | null; routeId: string | null; title: string };

/**
 * case.decided { answer: "yes", projectId, lead, title }: open that project, or - when it is
 * already open - add this idea to it. Returns the project, or null when nothing changed.
 */
export function openOrJoin(book: ProjectBook, ev: CaseEvent, source: Source): ReducedProject | null {
  const pl = ev.payload;
  const id = pl.projectId;
  if (!id) return null;
  const have = book.byId[id];
  if (have) {
    if (have.stopped || have.reward || have.sources.includes(source.id)) return null;
    have.sources.push(source.id);
    if (!have.authors.includes(source.from)) have.authors.push(source.from);
    if (source.fromUserId && !have.authorUserIds.includes(source.fromUserId)) have.authorUserIds.push(source.fromUserId);
    have.history.push(ev);
    return have;
  }
  const lead = pl.lead?.trim() || ev.actor;
  const p = fresh(book, id, {
    title: pl.title?.trim() || source.title, sources: [source.id], authors: [source.from], routeId: source.routeId,
    lead, members: [], leadUserId: pl.leadUserId ?? ev.actorUserId ?? null, memberUserIds: [],
    authorUserIds: source.fromUserId ? [source.fromUserId] : [], openedDay: ev.day | 0, openedBy: ev.actor, seed: Boolean(ev.seed),
  });
  if (pl.draft === true) {
    // A draft: the decider asks the lead to take it, unless they lead it themselves.
    const f = factsOf(p);
    p.draft = true;
    p.raiserNote = pl.raiserNote?.trim() ?? "";
    p.deciderUserId = ev.actorUserId ?? null;
    f.askId = ev.id;
    if (p.leadUserId !== null && p.leadUserId !== (ev.actorUserId ?? null)) {
      p.leadState = "pending";
      p.leadAskedDay = ev.day | 0;
    } else {
      f.takenDay = ev.day | 0;
    }
  }
  p.history.push(ev);
  return p;
}

/**
 * The working day the latest pause ends or ended, read off the history alone (never off today): its untilDay, or the day a
 * project.resumed ended it early. For a pause still running that is its untilDay, and the caller compares it with today. Null when
 * the project was never paused. Quiet counts from the day after this one. A later pause does not hide an earlier one's end:
 * each pause is closed by the next resume, the next pause or its own untilDay.
 */
export function pauseEndedDay(history: readonly CaseEvent[]): number | null {
  let until: number | null = null;
  let ended: number | null = null;
  for (const e of history) {
    if (e.type === "project.paused" && typeof e.payload.untilDay === "number") {
      // A pause that is still open when the next one starts ran to its own untilDay.
      if (until !== null) ended = Math.min(until, e.day | 0);
      until = e.payload.untilDay;
    } else if (e.type === "project.resumed" && until !== null) {
      ended = Math.min(until, e.day | 0);
      until = null;
    }
  }
  return until !== null ? until : ended;
}

/** One project.* event. Returns false when the event is not a project event at all. */
export function applyProjectEvent(book: ProjectBook, ev: CaseEvent, rules: LoopRules): boolean {
  const isFact = ev.type === "clock.due"; // a stored due fact on a project; on a case the case reducer takes it
  if (!isFact && !ev.type.startsWith("project.")) return false;
  const p = ev.target ? book.byId[ev.target] : undefined;
  if (!p) return !isFact;
  if (ev.type.startsWith("project.page.") || ev.type.startsWith("project.tool.")) {
    applyPageEvent(p, ev);
    p.history.push(ev);
    return true;
  }
  // bySync: a system actor wrote it; only the Jira sync may link a milestone to a version or mark a write pending.
  PROJECT_HANDLERS.get(ev.type)?.(p, { ev, pl: ev.payload ?? {}, d: ev.day | 0, live: p.stopped === null, bySync: ev.actor.startsWith("system:"), rules });
  p.history.push(ev);
  return true;
}
