// The company nobody has filled in yet: what a new company starts from, and what one without stored content shows. Pure.
import type { Role } from "@/config/roles";
import { DEMO_CLOCK } from "@/features/clock/types";
import type { Ledger, Metrics, Movement, Persona, RolePersona, Seed, ViewCopy } from "./types";

const NEUTRAL_WHO: Persona = { name: "", ini: "", line: "", handle: null };

const neutral = (id: Role, label: string): RolePersona => ({ id, label, dept: "", who: { ...NEUTRAL_WHO } });

/** The three home-screen personas with no person behind them: the labels only. */
export const NEUTRAL_PERSONAS: RolePersona[] = [neutral("member", "Employee"), neutral("leader", "Team leader"), neutral("manager", "Manager")];

const EMPTY_LEDGER: Ledger = {
  firstAnswer: "—", firstAnswerWas: "—", withinPromise: "—", withinPromiseWas: "—",
  escalated: 0, handedOver: 0, overrides: "—", overridesNote: "—",
};

const NO_MOVEMENT: Movement = { now: "—", was: "—", spark: [] };

const EMPTY_METRICS: Metrics = {
  discovery: { round: 0, interviewed: 0, note: "—" },
  signals: 0,
  ideaToDecision: { ...NO_MOVEMENT },
  valueBooked: { ...NO_MOVEMENT, delta: "—", sub: "—" },
  waitingDaysSaved: { now: "—", spark: [] },
  shippedWas: "—", shippedSpark: [],
  noOwnerWas: "—", noOwnerSpark: [],
  contributing: { ...NO_MOVEMENT },
  stoppedEarly: 0,
  nextCall: "—",
  answered: { replied: "—", median: "—", credited: 0 },
  you: { medianWait: "—" },
  lead: { medianAnswer: "—", withinPromise: "—" },
};

/** The titles and lead sentences of the pages, the same in every company. */
export const VIEWS: Record<string, ViewCopy> = {
  mine: {
    title: "What happened to what you sent",
    sub: "Every problem or idea you raised, who is answering it, when they owe you that answer, and what it changed once it shipped.",
  },
  inbox: { title: "Inbox", sub: "" },
  overview: { title: "Overview", sub: "" },
  problems: { title: "Problems named by employees", sub: "Root problems clustered from {signals} signals. People choose whether to sign their name." },
  ideas: {
    title: "Ideas from the organisation",
    sub: "Each idea is tagged on three case criteria — strategic fit, urgency and the manager KPI it moves. No score, no ranking of people.",
  },
  network: {
    title: "Collaboration across departments",
    sub: "Every project, the people on it, and where in the company it is waiting. Click a project or a person.",
  },
  progress: { title: "Does the system actually move", sub: "Twelve months of flow, where ideas stall, and whether people got an answer." }
};

/** A bare install: no people, no structure, no cases. A company's rules and goals come from its own tables. */
export const EMPTY_SEED: Seed = {
  clock: DEMO_CLOCK,
  seats: [], goals: [], spend: null,
  promiseDays: 5, outcomeDays: 14, hourCostEur: 45,
  depts: [], people: [], problems: [], ideas: [], initiatives: [], outcomes: [],
  personas: NEUTRAL_PERSONAS, leaders: [], routes: [], cases: [], waitingOn: [], buddies: [],
  stall: [], ledger: EMPTY_LEDGER, metrics: EMPTY_METRICS, views: VIEWS, projects: [],
};
