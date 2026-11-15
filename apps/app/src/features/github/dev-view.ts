// The Development tool's numbers, groups and step ties (plan DEV, D3, D5, D12, D13). Pure: facts, the project and the clock in, plain data out.
import { stepKey } from "@/features/projects/list-view";
import type { ReducedProject, Step } from "@/features/projects/types";
import type { Coverage, DeploymentFact, DevFacts, FindingFact, PullFact } from "./types";

const DAY = 86_400_000;
const SEVERITY_ORDER: FindingFact["severity"][] = ["critical", "high", "medium", "low", "unknown"];
const GROUP_ORDER = ["review", "failing", "draft", "merged"] as const;

export type PullStepCandidate = { stepId: string; stepKey: string };
export type PullRow = PullFact & {
  /** Set only for an unambiguous match (D13): the step Open step opens. */
  stepId: string | null;
  stepKey: string | null;
  /** Every step whose key matched. Two or more need an explicit chooser; none shows no step. */
  candidates: PullStepCandidate[];
};
export type DevGroup = { state: (typeof GROUP_ORDER)[number]; pulls: PullRow[] };
export type DevNumbers = {
  /** Each is null unless its collection was read completely (D12): never an exact zero for what was not read. */
  open: number | null;
  /** Null with no merged pull request in the window, or when the pulls are not complete. One decimal. */
  timeToMergeDays: number | null;
  deploysThisMonth: number | null;
  securityHigh: number | null;
};
export type DevView = {
  numbers: DevNumbers;
  /** The label each number carries: complete, partial or unavailable. */
  coverage: { open: Coverage; timeToMerge: Coverage; deploys: Coverage; security: Coverage };
  groups: DevGroup[];
  /** The newest deployment per environment, for display; the deploy number counts every deployment read. */
  deployments: DeploymentFact[];
  findings: FindingFact[];
};

const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Every step whose key is a whole word, case-insensitive, in the pull's title or branch (D5, D13). Dropped steps never match. */
export function stepOfPull(pull: Pick<PullFact, "title" | "branch">, steps: Step[]): PullStepCandidate[] {
  const haystack = `${pull.title}\n${pull.branch}`;
  const found: PullStepCandidate[] = [];
  for (const step of steps) {
    if (step.dropped) continue;
    const key = stepKey(step);
    if (!key) continue;
    if (new RegExp(`(?<![A-Za-z0-9])${escape(key)}(?![A-Za-z0-9])`, "i").test(haystack)) found.push({ stepId: step.id, stepKey: key });
  }
  return found;
}

const worst = (...parts: Coverage[]): Coverage => parts.includes("unavailable") ? "unavailable" : parts.includes("partial") ? "partial" : "complete";
const time = (iso: string | null): number => (iso ? Date.parse(iso) : NaN);

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

export function devView(facts: DevFacts, p: Pick<ReducedProject, "steps">, { now }: { now: Date }): DevView {
  const clock = now.getTime();
  const since = clock - 30 * DAY;
  const monthStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
  const monthEnd = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1);

  const rows: PullRow[] = facts.pulls.map((pull) => {
    const candidates = stepOfPull(pull, p.steps);
    const only = candidates.length === 1 ? candidates[0]! : null;
    return { ...pull, stepId: only?.stepId ?? null, stepKey: only?.stepKey ?? null, candidates };
  });
  const mergedInWindow = (pull: PullFact): boolean => { const at = time(pull.mergedAt); return pull.state === "merged" && at >= since && at <= clock; };
  const stamp = (pull: PullRow): number => (pull.state === "merged" ? time(pull.mergedAt) : time(pull.openedAt)) || 0;

  const groups: DevGroup[] = [];
  for (const state of GROUP_ORDER) {
    const pulls = rows.filter((pull) => pull.state === state && (state !== "merged" || mergedInWindow(pull))).sort((a, b) => stamp(b) - stamp(a) || b.number - a.number);
    if (pulls.length) groups.push({ state, pulls });
  }

  const durations = rows.filter(mergedInWindow).map((pull) => (time(pull.mergedAt) - time(pull.openedAt)) / DAY).filter((days) => Number.isFinite(days) && days >= 0);

  const deploys = facts.deployments.filter((d) => d.state === "success" && time(d.at) >= monthStart && time(d.at) < monthEnd).length;
  const newest = new Map<string, DeploymentFact>();
  for (const d of facts.deployments) {
    const kept = newest.get(d.environment);
    if (!kept || time(d.at) > time(kept.at)) newest.set(d.environment, d);
  }

  const seen = new Set<string>();
  const findings = facts.findings.filter((f) => { if (seen.has(f.id)) return false; seen.add(f.id); return true; })
    .sort((a, b) => SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity));

  const c = facts.coverage;
  const coverage = { open: c.pulls, timeToMerge: c.pulls, deploys: c.deployments, security: worst(c["code-scanning"], c.dependabot) };
  return {
    numbers: {
      open: coverage.open === "complete" ? rows.filter((pull) => pull.state === "review" || pull.state === "failing" || pull.state === "draft").length : null,
      timeToMergeDays: coverage.timeToMerge === "complete" && durations.length ? Math.round(median(durations) * 10) / 10 : null,
      deploysThisMonth: coverage.deploys === "complete" ? deploys : null,
      securityHigh: coverage.security === "complete" ? findings.filter((f) => f.severity === "critical" || f.severity === "high").length : null,
    },
    coverage,
    groups,
    deployments: [...newest.values()].sort((a, b) => a.environment.localeCompare(b.environment)),
    findings,
  };
}
