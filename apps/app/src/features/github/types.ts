// The plain facts the Development tool shows (plan DEV, D3, D12-D15). Facts only: sentences and numbers are built at render. Every
// value that GitHub names and NextUp does not know degrades to "unknown", never to a success.

/** Where a pull request stands, for the grouping of the list. */
export type PullState = "review" | "failing" | "draft" | "merged" | "closed";

/** A reviewer's latest decisive state (D13). A later comment does not revoke an approval; a state GitHub adds later is unknown. */
export type ReviewerState = "approved" | "waiting" | "changes" | "unknown";
/** One check or commit status of the head commit, combined from check runs and statuses (D13). Unfinished is running, unreadable is unknown. */
export type CheckState = "passed" | "failed" | "running" | "unknown";

export type PullFact = {
  number: number;
  title: string;
  /** The GitHub login. A name from GitHub, shown, never compared with a NextUp person. */
  author: string;
  branch: string;
  base: string;
  state: PullState;
  url: string;
  /** ISO 8601. */
  openedAt: string;
  mergedAt: string | null;
  /** Approvals observed (D13): never compared with a required number, which NextUp does not know. */
  approvals: number;
  reviewers: { name: string; state: ReviewerState }[];
  /** `ago` is a fact of the moment of reading, as GitHub timestamps it ("2h"); the tool shows it as it is. */
  checks: { name: string; state: CheckState; ago: string }[];
};

export type DeploymentFact = {
  environment: string;
  ref: string;
  /** The newest status of the deployment; an unknown GitHub state is unknown. */
  state: "success" | "failure" | "pending" | "unknown";
  /** ISO 8601. */
  at: string;
  url: string;
};

export type FindingFact = {
  /** Includes the source, so a code-scanning alert and a Dependabot alert with the same number are two findings. */
  id: string;
  source: "code-scanning" | "dependabot";
  severity: "critical" | "high" | "medium" | "low" | "unknown";
  text: string;
  url: string;
};

/** How much of a collection was read (D12): a bound reached or a call refused makes it partial or unavailable, never zero. */
export type Coverage = "complete" | "partial" | "unavailable";
export type DevSection = "pulls" | "deployments" | "code-scanning" | "dependabot";

export type DevFacts = {
  /** "owner/name". The facts are repository-wide, including pull requests no step links (D13). */
  repository: string;
  url: string;
  /** ISO 8601: when GitHub was read. A cached answer keeps its original time. */
  fetchedAt: string;
  coverage: Record<DevSection, Coverage>;
  pulls: PullFact[];
  deployments: DeploymentFact[];
  findings: FindingFact[];
};

/**
 * What the action answers. `not-configured` says why (D15): no connector (or no key), no repository linked for the project, or the
 * flag off. `no-access`: the viewer may not read the project, or GitHub refused the App. `offline`: GitHub did not answer.
 */
export type DevAnswer =
  | { state: "ok"; facts: DevFacts }
  | { state: "not-configured"; reason: "connector" | "repository" | "disabled" }
  | { state: "no-access" | "offline" };

/** The window event the page header's '+ Connect a tool' sends and the tool listens for. */
export const DEV_CONNECT_EVENT = "nextup:dev-connect";

/** Its detail (D15): scoped, so one page with two Development tools opens one dialog, in the tool it was meant for. */
export type DevConnectDetail = { projectId: string; pageId: string; toolId: string };
