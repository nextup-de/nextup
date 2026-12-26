// Selectors over the reduced projects. A project is seen from four sides: the lead's and the team's
// (their board), the authors' ("what my idea became"), the deputy's (a late start or measure), and
// a manager's (all of them).
import type { ReducedCase, State } from "@/features/cases/reducer";
import type { ReducedProject } from "./types";

export const projectById = (state: State, id: string): ReducedProject | undefined => state.projects.find((p) => p.id === id);

/** The project an archived idea became, if a yes opened (or joined) one. */
export const projectOfCase = (state: State, c: Pick<ReducedCase, "id" | "decided">): ReducedProject | undefined =>
  c.decided?.projectId ? projectById(state, c.decided.projectId) : state.projects.find((p) => p.sources.includes(c.id));

/** What a lead must do next on a project, as a fact - the page builds the sentence. "confirm" is the second person's move, never the lead's. */
export type ProjectMove = "baseline" | "start" | "steps" | "done" | "measure" | "reward" | "confirm" | null;

export function nextMove(p: ReducedProject, day: number): ProjectMove {
  switch (p.status) {
    case "planning": return p.baseline ? "start" : "baseline";
    case "running": return p.steps.length && p.steps.every((s) => s.column === "done") ? "done" : "steps";
    case "measuring": return p.checks.some((c) => !c.measured && day >= c.opensDay) ? "measure" : null;
    case "measured": return p.rewardDue ? "reward" : null;
    default: return null;
  }
}

/** Steps per column, in the order they were added. */
export const board = (p: ReducedProject) => ({
  todo: p.steps.filter((s) => s.column === "todo"),
  doing: p.steps.filter((s) => s.column === "doing"),
  blocked: p.steps.filter((s) => s.column === "blocked"),
  done: p.steps.filter((s) => s.column === "done"),
});

/** "P-12" */
export const projectLabel = (p: Pick<ReducedProject, "number">) => "P-" + p.number;

/** The open projects a yes may join: the decider leads them or is on the team. */
export function joinableProjects(projects: readonly ReducedProject[], userId: string | null, demo = true): ReducedProject[] {
  if (userId === null) return [];
  return projects.filter((p) =>
    (demo || !p.seed) && p.status !== "stopped" && p.status !== "recognised" && (p.leadUserId === userId || p.memberUserIds.includes(userId)));
}
