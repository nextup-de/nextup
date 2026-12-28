// What the lists read: the demo data switch, the ideas waiting for a decision, the median. No per-person ranking.
// Pure functions over seed + reduced state. Nothing here touches React or the database.
import type { ReducedCase, ReducedIdea, ReducedProblem, State } from "@/features/cases/reducer";
import type { Buddy, Initiative, Outcome, OrgPerson, Seed, Stall, WaitingOn } from "@/features/company/types";

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const a = [...values].sort((x, y) => x - y);
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

// Demo data on/off: one switch, every list reads through it. With demo data off only what was
// created in this browser remains - the honest day-one install.
export type DemoData = {
  problems: ReducedProblem[]; ideas: ReducedIdea[]; initiatives: Initiative[]; outcomes: Outcome[]; people: OrgPerson[];
  cases: ReducedCase[]; waitingOn: WaitingOn[]; buddies: Buddy[]; stall: Stall[];
};

export function demoData(seed: Seed, S: State, demo: boolean): DemoData {
  return {
    problems: demo ? S.problems : [], ideas: demo ? S.ideas : [], initiatives: demo ? seed.initiatives : [],
    outcomes: demo ? seed.outcomes : [], people: demo ? seed.people : [],
    cases: demo ? S.cases : S.cases.filter((c) => !c.seed), waitingOn: demo ? seed.waitingOn : [], buddies: seed.buddies, stall: demo ? seed.stall : [],
  };
}

// Overview -> "Answer owed": ideas awaiting a decision, longest wait first.
export const decisionsWaiting = (D: DemoData) =>
  D.ideas.filter((i) => i.status === "Awaiting decision").sort((a, b) => b.wait - a.wait);
