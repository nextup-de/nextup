// The shapes of one company's content, real or demo: its people, routes, cases, rules and figures. Every count on a page is
// derived from these. A real company's rows are read into them (lib/db/companies.ts), the demo's are written in features/demo.
import type { RuleApproval } from "@/features/cases/rule-steps";
import type { VisMember } from "@/features/cases/visibility";
import type { Role } from "@/config/roles";
import type { ApprovalConfig } from "@/features/approvals/types";
import type { SeatRow } from "@/features/auth/identity";
import type { CaseKind, SeedEvent } from "@/features/cases/events";
import type { ClockSpec } from "@/features/clock";
import type { LoopRules } from "@/features/loop/rules";
import type { SeedProject } from "@/features/projects/types";
import type { WrittenBrief } from "./written-brief";

export type Dept = { id: string; name: string; people: number };

type Signal = { quote: string; by: string };
type Trend = "Worsening" | "Flat" | "Improving";
type ProblemOwner = "none" | "ideas" | "trial";
export type Problem = {
  id: string; title: string; sub: string; detail: string;
  people: number; depts: string[]; trend: Trend; age: string; months: number; owner: ProblemOwner; timeLost: string;
  spark: number[]; ideas: string[]; signals: Signal[];
};

type IdeaStatus = "Awaiting decision" | "In trial" | "Building" | "Unfunded" | "Shipped";
// The three case-level criteria (board §17 - score the case, never the person). No number.
type Criteria = { fit: boolean; urgent: boolean; kpi: string | null };
export type Idea = {
  id: string; title: string; criteria: Criteria; problem: string; status: IdeaStatus; wait: number;
  expected: string; upside: string; effort: string; proposedBy: string; blocker?: string;
  rationale: string; team: string[]; teamNote: string; seedEvents?: SeedEvent[];
};

export type InitiativeStatus = "In trial" | "Building" | "Awaiting decision" | "Shipped" | "Proposed";
type Member = { name: string; role: string };
// stuckOn: the one person the initiative is waiting on right now (a decision, a signature, capacity).
type StuckOn = { name: string; reason: string };
export type Initiative = {
  id: string; name: string; depts: string[]; people: number; status: InitiativeStatus; stage: string; why: string; members: Member[];
  stuckOn?: StuckOn;
  idea?: string; // -> idea.id, when the initiative is the trial of an idea
};

// One row of the org chart. reportsTo -> another OrgPerson.name; null for the top of the company.
export type OrgPerson = { name: string; role: string; dept: string; reportsTo: string | null };

type Verdict = "As promised" | "Beat it" | "Short";
export type Outcome = { title: string; promised: string; actual: string; verdict: Verdict };

// Who is looking: the employee posts under a handle, everyone else by name.
export type Persona = { name: string; ini: string; line: string; handle: string | null; userId?: string | null };
export type RolePersona = { id: Role; label: string; dept: string; who: Persona };

// One row of the routing table (§19): request type -> owner · deputy · buddy next door.
type RouteOwner = { name: string; role: string; dept: string };
export type Route = {
  id: string; type: string; keys: string[]; owner: RouteOwner; deputy: string; buddy: string; wait: string;
  // Ids from the tables: the rule's roles and the first holder of each; null when absent.
  ownerRoleId?: string | null; ownerSeatId?: string | null; deputyRoleId?: string | null; deputySeatId?: string | null;
};

// A case as seeded. raisedDay is relative to demo day 0 (today); status, clock and assignee are derived by the reducer.
export type SeedCase = {
  id: string; kind?: CaseKind; title: string; from: string; fromDept: string; routeId: string | null; assignee: string;
  raisedDay: number; reason: string; upside: string; linkedIdea?: string; body: string; seedEvents?: SeedEvent[];
  fromUserId?: string | null; assigneeRoleHolderId?: string | null;
};

export type WaitingOn = { title: string; owner: string; dept: string; age: number; promised: number };
export type Buddy = { name: string; ini: string; dept: string; note: string };
export type Stall = { reason: string; days: number; share: number; note: string };

export type Ledger = {
  firstAnswer: string; firstAnswerWas: string; withinPromise: string; withinPromiseWas: string;
  escalated: number; handedOver: number; overrides: string; overridesNote: string;
};

export type Movement = { now: string; was: string; spark: number[] };
export type Metrics = {
  discovery: { round: number; interviewed: number; note: string };
  signals: number;
  ideaToDecision: Movement;
  valueBooked: Movement & { delta: string; sub: string };
  waitingDaysSaved: { now: string; spark: number[] };
  shippedWas: string; shippedSpark: number[];
  noOwnerWas: string; noOwnerSpark: number[];
  contributing: Movement;
  stoppedEarly: number;
  nextCall: string;
  answered: { replied: string; median: string; credited: number };
  you: { medianWait: string };
  lead: { medianAnswer: string; withinPromise: string };
};

/** Who a raise is posted as: the member's anonymous handle or their name (features/ideas/posting.ts). */
export type PostAs = "handle" | "name";

export type ViewCopy = { title: string; sub: string };

// The company's spend rule: who may spend how much without a sign-off (CompanyRule "spend").
export type SpendRule = { limitEur: number; text: string };
// One company goal, matched to cases by keyword.
export type SeedGoal = { goal: string; keys: string[] };

/** `spendLimitEur`: the cost up to which the role's holders approve alone; null or missing = no limit stored. */
export type SeedRole = { id: string; orgUnitId: string; reportsToId: string | null; title?: string; spendLimitEur?: number | null };

/** What a browser cannot work out because it does not get the id of whoever raised an idea under a handle (features/cases/veil/): the server's answers. */
export type ViewerFacts = {
  /** The ideas this viewer may open because the raiser works in their line. */
  lineCases: string[];
  /** Whom the company's rules ask to approve an idea, where leaving out the raiser changes it. */
  ruleApprovals: Record<string, RuleApproval[]>;
};

export type Seed = {
  promiseDays: number; outcomeDays: number;
  /** What an hour of work costs the demo company (rule hour_cost on a real company): prices the hours a result saves. */
  hourCostEur?: number;
  depts: Dept[]; people: OrgPerson[]; problems: Problem[]; ideas: Idea[]; initiatives: Initiative[]; outcomes: Outcome[];
  personas: RolePersona[]; leaders: string[]; routes: Route[]; cases: SeedCase[]; waitingOn: WaitingOn[]; buddies: Buddy[];
  seats: SeatRow[]; // filled from the OrgRoleHolder rows by structureSeed(), never from seedJson
  roles?: SeedRole[]; // the roles' unit and boss by id, filled by structureSeed() for the visibility rule; missing = none
  members?: VisMember[]; // the people without a seat this viewer's lists need, added per viewer by the app layout
  viewerFacts?: ViewerFacts; // added per viewer by the app layout; missing = nothing is hidden from this browser
  goals: SeedGoal[]; // filled from the Goal table by companySeed(), never from seedJson
  spend: SpendRule | null; // filled from the CompanyRule table by companySeed(), never from seedJson
  postAs?: PostAs; // who a member's raise is preselected as (CompanyRule "posting"); missing = the handle
  stall: Stall[]; ledger: Ledger; metrics: Metrics; views: Record<string, ViewCopy>;
  briefs?: Record<string, WrittenBrief>; // written AI briefs per idea id, instead of features/demo/briefs (the static demo's renamed copy)
  projects?: SeedProject[]; // accepted ideas being worked on, in every state (features/projects)
  clock: ClockSpec; // demo = the simulated day; set by companySeed() from the stage and the calendar, never from seedJson
  approvals?: ApprovalConfig; // the company's review and approval settings from the CompanyRule rows, set by companySeed(); missing = the empty config (the demo)
  managerUserIds?: string[]; // the user ids with the app role manager, set by companySeed()
  loop?: Partial<LoopRules>; // the company's discussion, measure and reward rules; missing = LOOP_DEFAULTS (features/loop/rules.ts)
};
