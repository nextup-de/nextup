// reduce(seed, log) -> { day, cases, ideas, problems, ledger }.
//
// Nothing mutates the seed. Every count, clock and status on the page is derived from
// seed + events at render time; a backend later just becomes another place the same events
// come from. Pure: never reads the DOM, never touches storage. New events are normal work; changing what an
// existing event means is Kevin's call (CLAUDE.md › Ask Kevin first).
//
// Time: `log.day` is the demo clock, 0 = today. Seed cases carry `raisedDay` as a negative
// offset; age = day - raisedDay. A paused clock (question sent) does not count towards the promise.
import type { ClockSpec } from "@/features/clock";
import type { SeatRow } from "@/features/auth/identity";
import type { OverloadState } from "@/features/overload/types";
import { EMPTY_APPROVAL_CONFIG, type ApprovalConfig, type ApprovalRoleInfo, type CaseApprovals, type CaseCost, type CaseReview } from "@/features/approvals/types";
import type { CaseEvent, CaseKind, EventLog } from "./events";
import type { AnyNoCategory } from "./no";
import type { RuleApproval } from "./rule-steps";
import type { CaseStep } from "./steps";
import type { Idea, Problem, Route, SeedCase, SeedRole, ViewerFacts } from "@/features/company/types";
import type { LoopRules } from "@/features/loop/rules";
import { finishProjects } from "@/features/projects/finish";
import { seedProject } from "@/features/projects/reduce";
import { freshCase, newContext, routeOf } from "./handlers/context";
import { deriveCase } from "./handlers/derive";
import { applyEvent } from "./handlers";
import type { ReducedProject, SeedProject } from "@/features/projects/types";

// A yes that names a project opens it (or adds this idea to it): the idea is archived from then on.
export type Decision = {
  answer: "yes" | "no"; reason: string; note: string; by: string; day: number; projectId?: string | null; lead?: string | null; byUserId?: string | null;
  // The reasoned no: the category of a no, what would make it a yes, the day it comes back, the case or project it duplicates.
  category: AnyNoCategory | null; changeIf: string; revisitDay: number | null; duplicateOf: string | null;
  // A no that thanks the raiser in Explore, with its reason (30 Nov 2026); absent on a yes and on older decisions.
  thanked?: boolean;
};
/** `fromSeatId`: the seat the case came from (Not mine goes back to it); `back` and `up`: the pass was Not mine / Send up. */
type HandOver = { from: string; fromUserId: string | null; to: string; toSeatId: string | null; why: string; day: number; fromSeatId: string | null; back: boolean; up: boolean };
type Answer = { text: string; by: string; byUserId: string | null; day: number };
/** `unanswered`: the day the clock gave the case back to the desk without an answer; null while it waits or once answered. */
type Question = { text: string; by: string; byUserId: string | null; day: number; answer: Answer | null; unanswered: number | null };
type Building = { day: number; days: number; expected: string; by: string; byUserId: string | null };
type Shipped = { day: number; outcome: string; outcomeNote: string; by: string; byUserId: string | null };
type Override = { proposed: string | null; chosen: string; day: number; by: string; byUserId: string | null };
// The promise rule (§11): miss the date and it moves to the deputy automatically. `live` = it
// crossed the line during this demo session (day 0 or later) - what the manager's ledger counts.
type Escalation = { to: string; from: string; day: number; live: boolean; toSeatId: string | null; toRoleId: string | null };
// The discussion stage (docs/plans/2026-10-15_idea-to-project.md): people are invited, the raiser
// revises, and every `discussEveryDays` a check-in ends the round - the next one or the decision.
type CheckIn = { round: number; day: number; by: string; byUserId: string | null; next: "round" | "decide"; open: string[]; note: string };
type Discussion = {
  startedDay: number; by: string; byUserId: string | null; invited: string[]; invitedUserIds: string[]; missing: string; rounds: CheckIn[];
  // derived: the round under way (the next check-in ends it), whether the last check-in said "decide",
  // and the day the last allowed round ends
  round: number; ready: boolean; lastDay: number;
  /** People who said the discussion is not for them (case.invite.declined). */
  declinedUserIds: string[];
};
// v1 is the case as raised; each case.revised adds the next one.
export type Version = { version: number; day: number; by: string; byUserId?: string | null; title: string; body: string; overall: number | null };
type CaseStatus = "open" | "discussion" | "decided" | "asked" | "building" | "shipped" | "withdrawn" | "merged" | "approval";

/** The raiser took the idea back before anyone decided it. */
type Withdrawal = { day: number; by: string; byUserId: string | null; note: string };

/** The raiser's second look at a no. `seatId`: the desk the server set, null when no occupied seat could take it; `decided`: its answer. */
export type Appeal = {
  text: string; day: number; by: string; byUserId: string | null; seatId: string | null;
  decided: { uphold: boolean; reason: string; by: string; byUserId: string | null; day: number } | null;
};

/** The desk closed the case as a duplicate of `into`: archived, off the desk, its clock stopped on `day`. */
type Merge = { into: string; day: number; by: string; byUserId: string | null; note: string };

/** The case is open on a desk again: a no came back on its revisit day, a second look was not upheld, or a stopped project's idea went back. */
type Reopen = { why: "revisit" | "appeal" | "stopped" | "resent"; day: number; by: string };

export type ReducedCase = {
  id: string; seed: boolean; kind: CaseKind; title: string; body: string; from: string; fromDept: string;
  // Ids next to the labels: who raised it, and the seat and role it sits on. Null when unknown.
  fromUserId: string | null; assigneeSeatId: string | null; assigneeRoleId: string | null;
  routeId: string | null; assignee: string; raisedDay: number; reason: string; upside: string; linkedIdea: string | null;
  status: CaseStatus; read: number | null; decided: Decision | null; withdrawn: Withdrawal | null; question: Question | null; handed: HandOver[];
  building: Building | null; shipped: Shipped | null; override: Override | null;
  discussion: Discussion | null; versions: Version[];
  // The reasoned no: every decision of the case, oldest first (`decided` is the latest live one), the passes people
  // made, the not-now in a row, the second look, the reopens, the day the current cycle began and the floor of the answer date.
  decisions: Decision[]; passes: number; notNowInRow: number; appeal: Appeal | null; reopens: Reopen[]; cycleStartDay: number; dueFloor: number | null;
  // Event order: the place in `history` of the latest reopen and of the latest decision, null when none.
  // Two events of one day have a total order only by this place; see features/cases/no.ts decisionKey and cycleEvents.
  reopenSeq: number | null; decidedSeq: number | null;
  // The raiser sees the whole way: the case this one follows up and the cases that follow it, the cases the
  // raise looked like, the merge into another case and the raisers merged into this one, the cases linked as related.
  // `mergedIn` carries user ids for the reducer's readers (the affected count by user id); a page shows only the count.
  follows: string | null; followedBy: string[]; sameAs: string | null; related: string[]; merged: Merge | null;
  mergedIn: { id: string; userId: string | null; day: number }[]; links: string[];
  // The idea's own SharePoint folder (case.folder): its project links the same folder at the yes. null until the folder job made it.
  folder: string | null;
  // Review and approvals: the review of the raise, the latest cost estimate, the active approval
  // run and the finished ones, and the id of the run whose final yes decided the case. null, null, null, [] and null until the first review or approval event.
  review: CaseReview | null; cost: CaseCost | null; approvals: CaseApprovals | null; approvalRuns: CaseApprovals[]; openingRunId: string | null;
  // The steps before the desk's yes (30 Nov 2026, features/cases/steps.ts), every round's, oldest first; the current round's count.
  steps: CaseStep[];
  // Who follows the idea (case.followed / case.unfollowed, Kevin 1 Dec 2026): user ids, for the notices to followers. Absent until someone follows.
  followers?: string[];
  pausedDays: number; pausedSince: number | null; history: CaseEvent[];
  // derived once every event is applied. `open` = still on a desk, waiting for a move: open or in discussion.
  // `archived` = decided either way, or withdrawn by the raiser; a yes then lives on as `decided.projectId`.
  route: Route | null; age: number; clock: number; open: boolean; archived: boolean; overdue: boolean; dueDay: number; escalated: Escalation | null;
};

type Cosign = { name: string; userId: string | null; day: number };
type IdeaQuestion = { text: string; by: string; byUserId: string | null; day: number; answer: null };
type Approval = { by: string; byUserId: string | null; day: number; note: string; funded: boolean };
export type ReducedIdea = Idea & { cosigners: Cosign[]; thread: IdeaQuestion[]; approved: Approval | null; seedWait: number };
export type ReducedProblem = Problem;

// The Wait ledger, now past the decision too: late starts and late measures move to the deputy.
type LedgerCounts = {
  handedOver: number; escalated: number; overrides: number;
  projectsEscalated: number; measuresOwed: number; unmeasured: number;
};
export type State = {
  day: number; cases: ReducedCase[]; ideas: ReducedIdea[]; problems: ReducedProblem[]; projects: ReducedProject[];
  ledger: LedgerCounts; rules: LoopRules; seats: SeatRow[]; routes: Route[]; clock: ClockSpec;
  /** The company's review and approval settings and its roles' titles and spend limits, as the seed carried them; the empty config and no roles without. */
  approvals: ApprovalConfig & { roles: ApprovalRoleInfo[] };
  /** Absences and desk episodes. Absent = empty: read it through overloadOf(state), so State literals in tests stay valid. */
  overload?: OverloadState;
  /** The user ids with the app role manager, as the seed carried them (companySeed); absent without a database. */
  managerUserIds?: readonly string[];
  /** Whom the rules ask on an idea whose raiser this browser does not get the id of, as the server worked it out (server/veil.ts). Never on the server. */
  ruleApprovals?: Readonly<Record<string, RuleApproval[]>>;
};

export type ReduceSeed = {
  cases: SeedCase[]; ideas: Idea[]; problems: Problem[]; routes: Route[]; promiseDays: number;
  projects?: SeedProject[]; loop?: Partial<LoopRules>; seats?: SeatRow[];
  roles?: readonly SeedRole[]; // the org chart, read for the fallback desk of a reopened case and, with their title and spend limit, by the approvals
  approvals?: ApprovalConfig; // the company's review and approval settings; missing = the empty config
  managerUserIds?: readonly string[]; // the active people with the app role manager (companySeed); missing = unknown
  viewerFacts?: ViewerFacts; // what the server worked out for one browser (server/veil.ts)
  clock?: ClockSpec; // missing = demo (render-time escalation); workdays = escalation only from clock.due facts
};

export function reduce(seed: ReduceSeed, log: EventLog): State {
  const ctx = newContext(seed, log);
  const { day, routes, cases, order, ideas, problems, rules, book } = ctx;

  seed.cases.forEach((row) => freshCase(ctx, row.id, { ...row, seatId: row.assigneeRoleHolderId ?? routeOf(ctx, row.routeId)?.ownerSeatId ?? null }, true));
  // An idea that is still waiting keeps waiting as the demo clock advances.
  seed.ideas.forEach((i) => {
    ideas[i.id] = { ...i, team: i.team.slice(), cosigners: [], thread: [], approved: null,
      wait: i.status === "Awaiting decision" ? i.wait + day : i.wait, seedWait: i.wait };
  });
  seed.problems.forEach((p) => { problems[p.id] = { ...p }; });
  (seed.projects ?? []).forEach((p) => seedProject(book, p));

  // Seed history first (in day order), then live events (in log order).
  const seedEvents: CaseEvent[] = [];
  const pushSeed = (target: string) => (ev: NonNullable<SeedCase["seedEvents"]>[number], k: number) =>
    seedEvents.push({ id: "seed_" + target + "_" + k, ts: 0, target: ev.target ?? target, seed: true, type: ev.type, day: ev.day, actor: ev.actor, actorUserId: ev.actorUserId ?? null, payload: ev.payload ?? {} });
  seed.cases.forEach((row) => (row.seedEvents ?? []).forEach(pushSeed(row.id)));
  seed.ideas.forEach((row) => (row.seedEvents ?? []).forEach(pushSeed(row.id)));
  (seed.projects ?? []).forEach((row) => (row.seedEvents ?? []).forEach(pushSeed(row.id)));
  seedEvents.sort((a, b) => a.day - b.day);

  const apply = (ev: CaseEvent) => applyEvent(ctx, ev);
  seedEvents.forEach(apply);
  log.events.forEach(apply);

  // Derived per case: age, clock, overdue, escalation, last action.
  const promise = seed.promiseDays || 5;
  order.forEach((id) => deriveCase(ctx, cases[id], promise));

  const projects = finishProjects(book, { day, promise, rules, projectStartDays: rules.projectStartDays, routeOf: (id) => routeOf(ctx, id), seats: seed.seats ?? [], workdays: ctx.workdays });

  const ledger: LedgerCounts = {
    handedOver: order.reduce((a, id) => a + cases[id].handed.length, 0),
    escalated: order.reduce((a, id) => a + (cases[id].escalated?.live ? 1 : 0), 0),
    overrides: order.reduce((a, id) => a + (cases[id].override ? 1 : 0), 0),
    projectsEscalated: projects.reduce((a, p) => a + (p.escalated?.live ? 1 : 0), 0),
    measuresOwed: projects.reduce((a, p) => a + p.checks.filter((k) => k.late).length, 0),
    unmeasured: projects.reduce((a, p) => a + (p.verdict === "not measured" ? 1 : 0), 0),
  };

  return {
    day,
    cases: order.map((id) => cases[id]),
    ideas: seed.ideas.map((i) => ideas[i.id]),
    problems: seed.problems.map((p) => problems[p.id]),
    projects,
    ledger,
    rules,
    seats: seed.seats ?? [],
    routes,
    clock: ctx.clock,
    overload: ctx.overload,
    ...(seed.managerUserIds ? { managerUserIds: seed.managerUserIds } : {}),
    ...(seed.viewerFacts ? { ruleApprovals: seed.viewerFacts.ruleApprovals } : {}),
    approvals: { ...(seed.approvals ?? EMPTY_APPROVAL_CONFIG), roles: (seed.roles ?? []).map((r) => ({ id: r.id, title: r.title ?? "", reportsToId: r.reportsToId, spendLimitEur: r.spendLimitEur ?? null })) },
  };
}
