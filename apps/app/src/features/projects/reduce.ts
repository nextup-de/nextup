// The project half of reduce(seed, log) (features/cases/reducer.ts calls into this). A project
// opens with the case.decided yes that names it, and changes only through project.* events.
// Pure like the case reducer: state in, state out, nothing stored.
import type { SeatRow } from "@/features/auth/identity";
import type { CaseEvent, CaseEventType, EventPayload } from "@/features/cases/events";
import { DONE_BY_DEFAULT_DAYS } from "@/features/clock/kinds/project";
import type { Route } from "@/features/demo/types";
import type { LoopRules } from "@/features/loop/rules";
import { templateStepId, templateSteps } from "@/features/templates/library";
import type { CheckDue, Invite, InviteRole, Milestone, MilestoneExternal, MilestoneSync, ProjectPage, ReducedProject, Request, SeedProject, Step, StepColumn, ToolInstance } from "./types";
import { STEP_COLUMNS, SYNC_SYSTEMS } from "./types";
import { readImpact, readSource, sourceLabel } from "./measure-source";
import { DEFAULT_PAGES, LIMITS, mergePlan, TOOL_KINDS } from "./pages";
import { revisionMatches } from "./result";
import { verdictOf } from "./verdict";
import { PROJECT_HANDLERS } from "./handlers";
import { applyPageEvent } from "./handlers/pages";
import { factsOf } from "./handlers/shared";

export { untouchedStepOf } from "./handlers/requests";

/** The paragraphs approvers added to the brief as conditions (plan GAT, D22), in the order given; joined to the goal's brief when the project is finished. */
const conditionsOf = new WeakMap<ReducedProject, string[]>();

/** A new draft waits for the last approval (plan GAT, D21): no start day, no draft escalation and no start until it is answered. A project the run did not open is left alone. */
export function setWaitingForApproval(p: ReducedProject, waiting: boolean): void {
  p.waitsForApproval = waiting;
}

/** The run's last yes decided the case on day `d`: the draft no longer waits, and its start day counts from the later of the lead taking it and this day (SET D14). */
export function approvalGiven(p: ReducedProject, d: number): void {
  p.waitsForApproval = false;
  p.approvalsPendingSince = Math.max(p.approvalsPendingSince ?? d, d);
}

/** An approver said yes with conditions: one more paragraph of the project's brief (D22). */
export function addCondition(p: ReducedProject, text: string): void {
  const list = conditionsOf.get(p) ?? [];
  list.push(text);
  conditionsOf.set(p, list);
}

export type ProjectBook = { byId: Record<string, ReducedProject>; order: string[] };

export const newBook = (): ProjectBook => ({ byId: {}, order: [] });

function fresh(book: ProjectBook, id: string, p: Pick<ReducedProject, "title" | "sources" | "authors" | "routeId" | "lead" | "members" | "leadUserId" | "memberUserIds" | "authorUserIds" | "openedDay" | "openedBy" | "seed">): ReducedProject {
  const project: ReducedProject = {
    id, number: 0, ...p,
    startedDay: null, doneDay: null, doneNote: "", stopped: null, baseline: null,
    steps: [], links: [], sync: null, measures: [], checks: [], verdict: null, reward: null, claimed: null,
    status: "planning", closed: false, rewardDue: false, dueDay: null, overdue: false, escalated: null, history: [],
    draft: false, leadState: "taken", leadAskedDay: null, template: null, invites: [], sponsorUserId: null, followerUserIds: [],
    goal: null, startDay: null, approvalsPendingSince: null, raiserNote: "", deciderUserId: null,
    doneBy: null, doneByMoves: [], pausedUntil: null, pauseWhy: "", lastActivityDay: null, checkInWeekday: null, howWeWorkNote: "", leadVacatedDay: null, latestUpdate: null,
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
    // A draft (D8, D10, D11): the decider asks the lead to take it, unless they lead it themselves.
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

/** The events that count as the project moving (MOV D12): the quiet and stalled clocks start over after each of them. */
const ACTIVITY_TYPES: ReadonlySet<CaseEventType> = new Set<CaseEventType>([
  "project.step.added", "project.step.moved", "project.step.edited", "project.update", "project.resumed", "project.handed", "project.lead.changed",
]);
/** What ends a standing stalled escalation: activity, a new done-by date, a pause (MOV D12; a new lead is an activity above). Done and stop end the running status itself. */
const STALLED_ENDERS: ReadonlySet<CaseEventType> = new Set<CaseEventType>([...ACTIVITY_TYPES, "project.doneby.moved", "project.paused"]);

/**
 * The working day the latest pause ends or ended, read off the history alone (never off today): its untilDay, or the day a
 * project.resumed ended it early. For a pause still running that is its untilDay, and the caller compares it with today. Null when
 * the project was never paused. Quiet counts from the day after this one (MOV D20). A later pause does not hide an earlier one's end:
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
  const isFact = ev.type === "clock.due"; // a stored due fact (CLK/D10) on a project; on a case the case reducer takes it
  if (!isFact && !ev.type.startsWith("project.")) return false;
  const p = ev.target ? book.byId[ev.target] : undefined;
  if (!p) return !isFact;
  if (ev.type.startsWith("project.page.") || ev.type.startsWith("project.tool.")) {
    applyPageEvent(p, ev);
    p.history.push(ev);
    return true;
  }
  // bySync: a system actor wrote it; only the Jira sync may link a milestone to a version or mark a write pending (plan JSY D9).
  PROJECT_HANDLERS.get(ev.type)?.(p, { ev, pl: ev.payload ?? {}, d: ev.day | 0, live: p.stopped === null, bySync: ev.actor.startsWith("system:"), rules });
  p.history.push(ev);
  return true;
}

type Finish = { day: number; promise: number; rules: LoopRules; projectStartDays?: number; routeOf: (id: string | null) => Route | null; seats?: readonly SeatRow[]; workdays?: boolean };

/**
 * The help asks of a project once its log is replayed (RES D19). An ask with no sponsor goes to a role: the route's owner role, or the deputy's when
 * the lead holds the owner seat (`toRoleId`, the same rule the stalled escalation uses; no route, no role). It is answered by the asked person's next
 * project.commented (the sponsor, or a holder of a seat of that role) in the log's order, and it stops waiting when its step is done, dropped or
 * removed, or the project is no longer running.
 */
function finishHelpAsks(p: ReducedProject, roleId: string | null, seats: readonly SeatRow[], day: number): void {
  for (const ask of p.helpAsks) {
    ask.toRoleId = ask.toUserId === null ? roleId : null;
    const at = p.history.findIndex((e) => e.id === ask.id);
    const asked = (e: CaseEvent) => e.actorUserId != null && (e.actorUserId === ask.toUserId
      || (ask.toRoleId !== null && seats.some((s) => s.roleId === ask.toRoleId && s.userId === e.actorUserId)));
    const answered = p.history.find((e, i) => i > at && e.type === "project.commented" && asked(e))?.day;
    const step = p.steps.find((x) => x.id === ask.stepId);
    const ended = !step ? p.history.find((e) => e.type === "project.step.edited" && e.payload.stepId === ask.stepId && e.payload.removed)?.day ?? day
      : step.dropped ? step.dropped.day
      : step.column === "done" ? step.doneDay ?? day
      : p.status !== "running" ? p.stopped?.day ?? p.doneDay ?? p.reward?.day ?? day
      : undefined;
    const days = [answered, ended].filter((x): x is number => x !== undefined);
    ask.answeredDay = days.length > 0 ? Math.min(...days) : null;
  }
}

/** Derived per project once every event is applied: status, checks, due day, escalation. */
export function finishProjects(book: ProjectBook, { day, promise, rules, projectStartDays = rules.projectStartDays, routeOf, seats = [], workdays = false }: Finish): ReducedProject[] {
  const list = book.order.map((id) => book.byId[id]);
  list.forEach((p, k) => {
    p.number = k + 1;
    const counted = p.baseline !== null && !p.baseline.none && rules.measure;
    p.checks = p.doneDay !== null && counted
      ? rules.measureDays.map((check): CheckDue => {
          const opensDay = (p.doneDay as number) + check;
          // A number that was sent back counts as not measured; it is due again `promise` working days after the latest questioning (RES D14).
          const measured = p.measures.some((m) => m.check === check && !m.sentBack);
          const back = p.measures.find((m) => m.check === check && m.sentBack)?.questions.at(-1);
          const dueDay = Math.max(opensDay + promise, back ? back.day + promise : 0);
          return { check, opensDay, dueDay, measured, late: !measured && day > dueDay };
        })
      : [];
    const allMeasured = p.checks.every((c) => c.measured);

    p.status = p.stopped ? "stopped"
      : p.reward ? "recognised"
      : p.doneDay !== null ? (allMeasured ? "measured" : "measuring")
      : p.startedDay !== null ? "running"
      : "planning";

    // The latest result that stands: a number sent back is not one (RES D14).
    const standing = p.measures.filter((m) => !m.sentBack);
    const last = standing[standing.length - 1];
    p.verdict = !rules.measure ? null : last ? last.verdict : p.doneDay !== null && !counted ? "not measured" : null;
    // A reward falls due only on a confirmed latest measure with verdict better (LOOP/D18).
    const counts = rules.measure && last !== undefined && last.confirmed;
    p.rewardDue = p.status === "measured" && rules.recognition && rules.reward.kind !== "none" && counts && last.verdict === "better";
    // The day the confirmation made the reward due (RES D17): the later of the result's day and its confirmation's.
    p.rewardDueDay = p.rewardDue && last ? Math.max(last.day, last.confirmedDay ?? last.day) : null;
    const noRewardPossible = rules.reward.kind === "none" || !rules.recognition || !rules.measure || (counts && last.verdict !== "better");
    // A project done without a baseline number is "not measured" and closes at done, also under a reward rule (MOV D24).
    p.closed = p.status === "stopped" || p.status === "recognised" || (p.status === "measured" && (noRewardPossible || p.baseline?.none === true));

    // The done-by date: the latest move, else the goal's, else the default after the start (MOV D19).
    const moved = p.doneByMoves[p.doneByMoves.length - 1];
    p.doneBy = p.startedDay === null ? null : moved?.doneBy ?? p.goal?.doneBy ?? p.startedDay + DONE_BY_DEFAULT_DAYS;
    // The latest day of the project moving (MOV D12). A pause ends by itself once `day` is past pausedUntil; the field is kept
    // as it is (paused means day <= pausedUntil), so the clock reads the end from it and from the history (pauseEndedDay).
    p.lastActivityDay = p.startedDay === null ? null : p.history.reduce((m, e) => (ACTIVITY_TYPES.has(e.type) ? Math.max(m, e.day | 0) : m), p.startedDay);

    const nextCheck = p.checks.find((c) => !c.measured);
    // A draft in planning has the start day of D14, none while the lead has not taken it; every other project keeps today's rule.
    const draftPlanning = p.draft && p.status === "planning";
    const facts = draftPlanning ? factsOf(p) : null;
    // The conditions approvers named join the brief the lead wrote (GAT D22); the goal's own text stays what it was written as.
    const conditions = conditionsOf.get(p) ?? [];
    if (p.goal !== null && conditions.length > 0) p.goal = { ...p.goal, brief: [p.goal.brief, ...conditions].filter(Boolean).join("\n\n") };
    // A draft that waits for approval has no start day, like one whose lead has not taken it (GAT D21).
    const waiting = p.waitsForApproval ?? false;
    if (facts) {
      const taken = p.leadState === "taken" && !waiting ? facts.takenDay : null;
      p.startDay = taken === null ? null : facts.movedStart ?? Math.max(taken, p.approvalsPendingSince ?? taken) + projectStartDays;
    }
    p.dueDay = facts ? p.startDay : p.status === "planning" ? p.openedDay + promise : p.status === "measuring" && nextCheck ? nextCheck.dueDay : null;
    p.overdue = p.dueDay !== null && day > p.dueDay;
    const route = routeOf(p.routeId);
    // The lead is the route owner when the owner seat's user is the lead's user (by id, never by name).
    const ownerUser = route?.ownerSeatId ? seats.find((s) => s.id === route.ownerSeatId)?.userId ?? null : null;
    const leadIsOwner = p.leadUserId !== null && ownerUser === p.leadUserId;
    const to = route ? (leadIsOwner ? route.deputy : route.owner.name) : null;
    const toSeatId = route ? (leadIsOwner ? route.deputySeatId : route.ownerSeatId) ?? null : null;
    const toRoleId = route ? (leadIsOwner ? route.deputyRoleId : route.ownerRoleId) ?? null : null;
    finishHelpAsks(p, toRoleId, seats, day);
    if (!workdays) {
      p.escalated = p.overdue && to && p.dueDay !== null
        ? { to, toSeatId, toRoleId, from: p.lead, day: p.dueDay + 1, live: p.dueDay + 1 >= 0, what: draftPlanning ? "draft" : p.status === "planning" ? "start" : "measure" }
        : null;
      return;
    }
    if (facts) {
      // A draft (D15): the latest draft fact since the lead last changed, for the lead now; it ends when the start day is moved.
      const from = facts.reassignedAt + 1;
      const at = p.history.findLastIndex((e, i) => i >= from && e.type === "clock.due" && e.payload.kind === "draft" && (e.payload.userId === undefined || e.payload.userId === null || e.payload.userId === p.leadUserId));
      const fact = at >= 0 ? p.history[at] : undefined;
      const seat = fact ? seats.find((s) => s.id === fact.payload.toRoleHolderId) : undefined;
      p.escalated = fact && seat && p.leadState === "taken" && !waiting
        ? { to: seat.label, toSeatId: seat.id, toRoleId: seat.roleId, from: p.lead, day: (fact.payload.dueDay ?? p.dueDay ?? 0) + 1, live: facts.movedAt < at, what: "draft" }
        : null;
      return;
    }
    if (p.status === "running") {
      // A stalled fact (MOV D12) stands until something after it, in the order of the log (not by day alone), moved the project:
      // activity, a new done-by date, a pause or a new lead. Done and stop leave the running status.
      const at = p.history.findLastIndex((e) => e.type === "clock.due" && e.payload.kind === "stalled");
      const fact = at >= 0 ? p.history[at] : undefined;
      const seat = fact ? seats.find((x) => x.id === fact.payload.toRoleHolderId) : undefined;
      const toUserId = fact?.payload.userId ?? null;
      const standing = fact !== undefined && (seat !== undefined || toUserId !== null) && !p.history.some((e, i) => i > at && STALLED_ENDERS.has(e.type));
      p.escalated = standing && fact
        ? { to: seat?.label ?? "", toSeatId: seat?.id ?? null, toRoleId: seat?.roleId ?? null, toUserId, from: p.lead, day: fact.payload.dueDay ?? 0, live: true, what: "stalled" }
        : null;
      return;
    }
    // Workdays (D11): a start fact while planning, a measure fact for a check still owed; nothing else escalates.
    const what = p.status === "planning" ? "start" : p.status === "measuring" ? "measure" : null;
    const fact = what === null ? undefined : [...p.history].reverse().find((e) => {
      if (e.type !== "clock.due" || e.payload.kind !== what) return false;
      return what === "start" || p.checks.some((c) => c.check === e.payload.check && !c.measured);
    });
    const seat = fact ? seats.find((s) => s.id === fact.payload.toRoleHolderId) : undefined;
    p.escalated = fact && seat && what
      ? { to: seat.label, toSeatId: seat.id, toRoleId: seat.roleId, from: p.lead, day: (fact.payload.dueDay ?? p.dueDay ?? 0) + 1, live: true, what }
      : null;
  });
  return list;
}
