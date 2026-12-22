// The Milestones tool's rules: a milestone's state, progress and estimate, the create form's checks and
// the unsent comment 'Ask <person> in a comment' prepares. Pure.
import type { Milestone, ReducedProject, Step, StepColumn } from "./types";
import type { MessageKey } from "@/i18n";

/** What a new milestone is made from (the act on the page fills in its id). */
export type MilestoneInput = { title: string; startDay?: number | null; dueDay: number; note?: string };

type MilestoneState = "planned" | "running" | "atRisk" | "shipped";
export type Estimate = { kind: "none" } | { kind: "some"; endDay: number; lateDays: number };
export type MilestoneCard = {
  milestone: Milestone;
  state: MilestoneState;
  steps: Step[];
  progress: Record<StepColumn, number> & { total: number };
  /** Days until it ships (negative: past its day). */
  daysLeft: number;
  estimate: Estimate;
  /** A blocked step that waits on a person: whom 'Ask <person> in a comment' goes to. */
  ask: { step: Step; userId: string; name: string } | null;
};

const open = (s: Step) => !s.dropped && s.column !== "done";

/** Days on which at least one of the steps was blocked, up to and including `day`; overlapping periods count once. */
export function blockedDays(p: Pick<ReducedProject, "history">, steps: readonly Step[], day: number): number {
  const days = new Set<number>();
  for (const step of steps) {
    let since: number | null = null;
    const moves = p.history.filter((e) => e.type === "project.step.moved" && e.payload.stepId === step.id);
    for (const e of moves) {
      const column = e.payload.to;
      if (column === "blocked") { since ??= e.day; continue; }
      if (since !== null) { for (let d = since; d < e.day; d++) days.add(d); since = null; }
    }
    if (since !== null) for (let d = since; d <= day; d++) days.add(d);
  }
  return days.size;
}

/** The latest due day of the open steps plus the days any of them was blocked. No due days: no estimate. */
export function estimate(m: Pick<Milestone, "dueDay">, steps: readonly Step[], day: number, p: Pick<ReducedProject, "history">): Estimate {
  const dues = steps.filter(open).flatMap((s) => (s.dueDay === null ? [] : [s.dueDay]));
  if (dues.length === 0) return { kind: "none" };
  const endDay = Math.max(...dues) + blockedDays(p, steps, day);
  return { kind: "some", endDay, lateDays: Math.max(0, endDay - m.dueDay) };
}

export function milestoneCards(p: Pick<ReducedProject, "milestones" | "steps" | "history">, day: number): MilestoneCard[] {
  return [...p.milestones].sort((a, b) => a.dueDay - b.dueDay || a.title.localeCompare(b.title)).map((milestone) => {
    const steps = p.steps.filter((s) => !s.dropped && s.milestoneId === milestone.id);
    const progress = { todo: 0, doing: 0, blocked: 0, done: 0, total: steps.length };
    for (const s of steps) progress[s.column]++;
    const est = estimate(milestone, steps, day, p);
    const late = est.kind === "some" && milestone.dueDay < est.endDay;
    const started = steps.some((s) => s.column === "doing" || s.column === "done" || s.startedDay !== null);
    const state: MilestoneState = milestone.shipped ? "shipped" : progress.blocked > 0 || late ? "atRisk" : started ? "running" : "planned";
    const waiting = steps.find((s) => s.column === "blocked" && s.waitingOn?.kind === "person" && s.waitingOn.userId);
    const ask = waiting?.waitingOn?.userId ? { step: waiting, userId: waiting.waitingOn.userId, name: waiting.waitingOn.name ?? "" } : null;
    return { milestone, state, steps, progress, daysLeft: milestone.dueDay - day, estimate: est, ask };
  });
}

export type MilestoneIssue = "title" | "note" | "due" | "dates";
/** The create form's checks, the same limits the server holds (title 1-80, note up to 1000, start not after due). */
export function validMilestone(input: Partial<MilestoneInput> & { title: string }): MilestoneIssue | null {
  const title = input.title.trim();
  if (title.length < 1 || title.length > 80) return "title";
  if ((input.note ?? "").trim().length > 1000) return "note";
  if (typeof input.dueDay !== "number" || !Number.isInteger(input.dueDay)) return "due";
  if (input.startDay !== undefined && input.startDay !== null && (!Number.isInteger(input.startDay) || input.startDay > input.dueDay)) return "dates";
  return null;
}

/** The unsent comment for that step: it mentions the person; nothing is sent until the user sends it. */
export function askDraft(step: Pick<Step, "id">, person: { name: string }, intro = ""): { stepId: string; text: string } {
  return { stepId: step.id, text: `@${person.name} ${intro}`.trimEnd() + (intro ? "" : " ") };
}

/** The Milestones tool's message keys, by the short name its parts use. A key with `count` picks its _one or _other form in the catalog. */
export const MILESTONE_KEYS = {
  label: "projectPlan.milestones",
  search: "projectPlan.milestonesSearch",
  notShipped: "projectPlan.milestonesNotShipped",
  shipped: "projectPlan.milestonesShipped",
  create: "projectPlan.milestonesCreate",
  statePlanned: "projectPlan.milestonesStatePlanned",
  stateRunning: "projectPlan.milestonesStateRunning",
  stateAtRisk: "projectPlan.milestonesStateAtRisk",
  stateShipped: "projectPlan.milestonesShipped",
  startsShips: "projectPlan.milestonesStartsShips",
  shipsLead: "projectPlan.milestonesShipsLead",
  daysLeft: "projectPlan.milestonesDaysLeft",
  daysLate: "projectPlan.milestonesDaysLate",
  owner: "projectPlan.milestonesOwner",
  progress: "projectPlan.milestoneSteps",
  estimateLate: "projectPlan.milestonesEstimateLate",
  estimateOnTime: "projectPlan.milestonesEstimateOnTime",
  estimateNone: "projectPlan.milestonesEstimateNone",
  estimateInfoLabel: "projectPlan.milestonesEstimateInfoLabel",
  estimateInfo: "projectPlan.milestonesEstimateInfo",
  ask: "projectPlan.milestonesAsk",
  askIntro: "projectPlan.milestonesAskIntro",
  noSteps: "projectPlan.milestoneNoSteps",
  addSteps: "projectPlan.milestonesAddSteps",
  pickerLabel: "projectPlan.milestonesPickerLabel",
  pickerEmpty: "projectPlan.milestonesPickerEmpty",
  pickerAdd: "projectPlan.quickAddSubmit",
  pickerClose: "projectPlan.milestonesPickerClose",
  menu: "projectPlan.milestonesMenu",
  markShipped: "projectPlan.milestonesMarkShipped",
  reopen: "projectPlan.milestoneUnship",
  dialogTitle: "projectPlan.milestonesCreate",
  name: "projectPlan.milestonesName",
  starts: "projectPlan.milestonesStarts",
  ships: "projectPlan.milestonesShipsLead",
  description: "projectPlan.milestonesDescription",
  cancel: "projectPlan.quickAddCancel",
  issueTitle: "projectPlan.milestonesIssueTitle",
  issueNote: "projectPlan.milestonesIssueNote",
  issueDue: "projectPlan.milestonesIssueDue",
  issueDates: "projectPlan.milestonesIssueDates",
  badDay: "projectPlan.milestonesBadDay",
  empty: "projectPlan.milestonesEmpty",
  emptyFilter: "projectPlan.milestonesEmptyFilter",
} as const satisfies Record<string, MessageKey>;

export type MilestonesKey = keyof typeof MILESTONE_KEYS;
