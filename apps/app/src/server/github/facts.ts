// The pure mapping from what GitHub answered to the plain facts of the Development tool (plan DEV, D3, D12, D13). No fetch, no clock
// except the `nowMs` the caller passes. A value GitHub names and NextUp does not know degrades to "unknown", never to a success; a link is
// built here from the repository, never taken from an answer unvalidated.
import type { CheckState, Coverage, DeploymentFact, DevFacts, DevSection, FindingFact, PullFact, PullState, ReviewerState } from "@/features/github/types";

const DAY = 86_400_000;
export const DISPLAY_PULLS = 30;
const KEEP_PULLS = 100;
const WINDOW_DAYS = 30;

type Rec = Record<string, unknown>;
const rec = (x: unknown): Rec => (typeof x === "object" && x !== null ? (x as Rec) : {});
const str = (x: unknown): string => (typeof x === "string" ? x : "");
const num = (x: unknown): number | null => (typeof x === "number" && Number.isFinite(x) ? x : null);
const arr = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
const time = (x: unknown): number => { const t = Date.parse(str(x)); return Number.isNaN(t) ? 0 : t; };

/** What the client read. A `null` detail was asked for and not answered; a missing key was not asked for. */
export type RawRead = {
  owner: string;
  name: string;
  nowMs: number;
  coverage: Record<DevSection, Coverage>;
  pulls: unknown[];
  details: Record<number, { reviews: unknown[] | null; runs: unknown[] | null; statuses: unknown[] | null }>;
  deployments: unknown[];
  /** The statuses of each deployment, by deployment id. */
  deploymentStatuses: Record<string, unknown[] | null>;
  codeScanning: unknown[];
  dependabot: unknown[];
};

export const repoUrl = (owner: string, name: string) => `https://github.com/${owner}/${name}`;

/** The pull requests the tool holds: open ones and those merged in the last 30 days, newest update first (the list arrives so). */
export function keptPulls(list: unknown[], nowMs: number): Rec[] {
  const since = nowMs - WINDOW_DAYS * DAY;
  return list.map(rec).filter((p) => str(p.state) === "open" || (str(p.merged_at) !== "" && time(p.merged_at) >= since)).slice(0, KEEP_PULLS);
}

/** The numbers whose reviews and checks are read: the displayed ones. Lists first, details after (D12). */
export const pullsNeedingDetail = (list: unknown[], nowMs: number): number[] =>
  keptPulls(list, nowMs).slice(0, DISPLAY_PULLS).map((p) => num(p.number)).filter((n): n is number => n !== null);

const monthStart = (nowMs: number) => { const d = new Date(nowMs); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1); };

/** Every deployment of the UTC calendar month, and the newest of each environment: the ones whose newest status is read. */
export function deploymentsNeedingStatus(list: unknown[], nowMs: number): string[] {
  const ids = new Set<string>();
  const seen = new Set<string>();
  const from = monthStart(nowMs);
  for (const d of list.map(rec).sort((a, b) => time(b.created_at) - time(a.created_at))) {
    const id = String(num(d.id) ?? "");
    if (!id) continue;
    const env = str(d.environment);
    if (!seen.has(env)) { seen.add(env); ids.add(id); }
    if (time(d.created_at) >= from) ids.add(id);
  }
  return [...ids];
}

export function agoOf(thenMs: number, nowMs: number): string {
  const s = Math.max(0, Math.floor((nowMs - thenMs) / 1000));
  if (s < 3600) return `${Math.max(1, Math.floor(s / 60))}m`;
  if (s < 86_400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86_400)}d`;
}

/** The latest decisive review of each person wins; a later comment does not revoke an approval (D13). */
export function reviewersOf(pull: Rec, reviews: unknown[]): { name: string; state: ReviewerState }[] {
  const byUser = new Map<string, { name: string; state: ReviewerState; at: number }>();
  const sorted = reviews.map(rec).sort((a, b) => time(a.submitted_at) - time(b.submitted_at));
  for (const r of sorted) {
    const user = rec(r.user);
    const id = String(num(user.id) ?? str(user.login));
    const login = str(user.login);
    if (!id || !login) continue;
    const s = str(r.state).toUpperCase();
    const state: ReviewerState | null = s === "APPROVED" ? "approved" : s === "CHANGES_REQUESTED" ? "changes" : s === "DISMISSED" ? "waiting" : s === "COMMENTED" || s === "PENDING" ? null : "unknown";
    if (state === null) { if (!byUser.has(id)) byUser.set(id, { name: login, state: "waiting", at: 0 }); continue; }
    byUser.set(id, { name: login, state, at: time(r.submitted_at) });
  }
  for (const u of arr(pull.requested_reviewers).map(rec)) {
    const id = String(num(u.id) ?? str(u.login));
    // A review requested again after a decision is waiting again.
    if (str(u.login) && !byUser.has(id)) byUser.set(id, { name: str(u.login), state: "waiting", at: 0 });
    else if (str(u.login)) { const cur = byUser.get(id)!; byUser.set(id, { ...cur, state: "waiting" }); }
  }
  return [...byUser.values()].map(({ name, state }) => ({ name, state }));
}

const FAILED_RUN = new Set(["failure", "timed_out", "cancelled", "action_required", "startup_failure", "stale"]);
const PASSED_RUN = new Set(["success", "neutral", "skipped"]);

/** Check runs and commit statuses of one head commit, one entry per name, the latest of a name winning (D13). */
export function checksOf(runs: unknown[] | null, statuses: unknown[] | null, nowMs: number): PullFact["checks"] {
  const out = new Map<string, { state: CheckState; at: number }>();
  const put = (name: string, state: CheckState, at: number) => { const cur = out.get(name); if (!cur || at >= cur.at) out.set(name, { state, at }); };
  for (const r of runs?.map(rec) ?? []) {
    const name = str(r.name);
    if (!name) continue;
    const at = time(r.completed_at) || time(r.started_at);
    const conclusion = str(r.conclusion);
    put(name, str(r.status) !== "completed" ? "running" : FAILED_RUN.has(conclusion) ? "failed" : PASSED_RUN.has(conclusion) ? "passed" : "unknown", at);
  }
  for (const c of statuses?.map(rec) ?? []) {
    const name = str(c.context);
    if (!name) continue;
    const s = str(c.state);
    put(name, s === "success" ? "passed" : s === "failure" || s === "error" ? "failed" : s === "pending" ? "running" : "unknown", time(c.updated_at) || time(c.created_at));
  }
  const list = [...out.entries()].map(([name, v]) => ({ name, state: v.state, ago: agoOf(v.at, nowMs) }));
  // Details that could not be read stay unknown, never an empty "all green".
  if ((runs === null || statuses === null) ) list.push({ name: "checks", state: "unknown", ago: "" });
  return list;
}

function pullState(p: Rec, checks: PullFact["checks"]): PullState {
  if (str(p.merged_at)) return "merged";
  if (str(p.state) === "closed") return "closed";
  if (p.draft === true) return "draft";
  return checks.some((c) => c.state === "failed") ? "failing" : "review";
}

export function deploymentState(s: string): DeploymentFact["state"] {
  if (s === "success") return "success";
  if (s === "failure" || s === "error") return "failure";
  if (s === "pending" || s === "queued" || s === "in_progress") return "pending";
  return "unknown";
}

export const severityOf = (s: unknown): FindingFact["severity"] => {
  const v = str(s).toLowerCase();
  return v === "critical" || v === "high" || v === "medium" || v === "low" ? v : "unknown";
};

const SAFE_PATH = (owner: string, name: string, kind: "code-scanning" | "dependabot") =>
  new RegExp(`^https://github\\.com/${owner.replace(/[.]/g, "\\.")}/${name.replace(/[.]/g, "\\.")}/security/${kind}/\\d+$`);

function findingsOf(raw: RawRead): FindingFact[] {
  const out: FindingFact[] = [];
  for (const source of ["code-scanning", "dependabot"] as const) {
    for (const a of (source === "code-scanning" ? raw.codeScanning : raw.dependabot).map(rec)) {
      const number = num(a.number);
      if (number === null) continue;
      const rule = rec(a.rule);
      const advisory = rec(a.security_advisory);
      const severity = source === "code-scanning" ? severityOf(rule.security_severity_level) : severityOf(advisory.severity);
      const text = source === "code-scanning" ? str(rule.description) || str(rule.id) : str(advisory.summary);
      const given = str(a.html_url);
      const fallback = `${repoUrl(raw.owner, raw.name)}/security/${source}`;
      out.push({ id: `${source}:${number}`, source, severity, text, url: SAFE_PATH(raw.owner, raw.name, source).test(given) ? given : fallback });
    }
  }
  return out;
}

export function factsOf(raw: RawRead): DevFacts {
  const base = repoUrl(raw.owner, raw.name);
  const coverage = { ...raw.coverage };
  const partial = (section: DevSection) => { if (coverage[section] === "complete") coverage[section] = "partial"; };

  const pulls: PullFact[] = keptPulls(raw.pulls, raw.nowMs).map((p, index) => {
    const number = num(p.number) ?? 0;
    const detail = index < DISPLAY_PULLS ? raw.details[number] : undefined;
    if (index < DISPLAY_PULLS && (!detail || detail.reviews === null || detail.runs === null || detail.statuses === null)) partial("pulls");
    const reviewers = reviewersOf(p, detail?.reviews ?? []);
    const checks = detail ? checksOf(detail.runs, detail.statuses, raw.nowMs) : [];
    return {
      number,
      title: str(p.title),
      author: str(rec(p.user).login),
      branch: str(rec(p.head).ref),
      base: str(rec(p.base).ref),
      state: pullState(p, checks),
      // Built, not taken: a raw html_url never becomes a link.
      url: `${base}/pull/${number}`,
      openedAt: str(p.created_at),
      mergedAt: str(p.merged_at) || null,
      approvals: reviewers.filter((r) => r.state === "approved").length,
      reviewers,
      checks,
    };
  });

  const deployments: DeploymentFact[] = [];
  const want = new Set(deploymentsNeedingStatus(raw.deployments, raw.nowMs));
  for (const d of raw.deployments.map(rec).sort((a, b) => time(b.created_at) - time(a.created_at))) {
    const id = String(num(d.id) ?? "");
    if (!want.has(id)) continue;
    const statuses = raw.deploymentStatuses[id];
    if (!statuses) partial("deployments");
    const newest = (statuses ?? []).map(rec).sort((a, b) => time(b.created_at) - time(a.created_at))[0];
    deployments.push({
      environment: str(d.environment),
      ref: str(d.ref),
      state: newest ? deploymentState(str(newest.state)) : "unknown",
      at: str(d.created_at),
      // A deployment's own URLs are free text; the link is the repository's deployments page.
      url: `${base}/deployments`,
    });
  }

  return { repository: `${raw.owner}/${raw.name}`, url: base, fetchedAt: new Date(raw.nowMs).toISOString(), coverage, pulls, deployments, findings: findingsOf(raw) };
}
