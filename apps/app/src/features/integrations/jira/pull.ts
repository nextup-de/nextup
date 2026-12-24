// Jira -> NextUp: the events to append, decided from what Jira says. Pure: the reduced state, the
// issues (with their changelog) and comments Jira returned, and the settings in; events out. Each
// event carries its idempotency key, so reading the same change twice (the poll window overlaps,
// the hourly reconcile reads everything) writes it once.
//
// The echo-loop rules live here:
//  - a change made by the integration account is ours coming back: skipped;
//  - nothing is written when NextUp already shows what Jira shows (compare before acting);
//  - when Jira's latest status change is the sync's own, NextUp has moved on since: NextUp wins.
import type { EventPayload } from "@/features/cases/events";
import type { ReducedProject } from "@/features/projects/types";
import { adfToText } from "./adf";
import { epicKeyOf, isOpenProject, jiraIndex, summaryOf, syncMode } from "./map";
import { jiraIssueUrl } from "./settings";
import { columnFor, sameState } from "./status";
import type { JiraAccount, JiraComment, JiraHistory, JiraIssue, JiraSettings } from "./types";
import { ellipsize } from "@/lib/utils/text";

/** An event for the runner to append as the sync actor (after parseInbound and maySystemAppend). */
export type PullEvent = {
  type: "project.step.moved" | "project.step.edited" | "project.step.added" | "project.commented";
  target: string;
  payload: EventPayload;
  idemKey: string;
};

export type PullInput = {
  state: { projects: readonly ReducedProject[] };
  settings: JiraSettings;
  /** The integration account: what it did itself is skipped. Null = not known yet, nothing is skipped. */
  account: JiraAccount | null;
  enabledAt: Date | null;
  issues: readonly JiraIssue[];
  /** Comments by issue key, only for the issues the runner asked about. */
  comments: Readonly<Record<string, readonly JiraComment[]>>;
  /** Only comments created after this are taken (the first pull starts at enabledAt, never at the issue's birth). */
  commentsSince: Date | null;
};

export const MAX_COMMENT = 2000;
const MAX_STEP_TEXT = 500;

const when = (iso: string | undefined): number => {
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isFinite(t) ? t : 0;
};

/** The newest history that touched this field, or null. Jira does not promise an order. */
function latestChange(issue: JiraIssue, field: string): JiraHistory | null {
  let best: JiraHistory | null = null;
  for (const h of issue.changelog?.histories ?? []) {
    if (!h.items.some((i) => i.field === field)) continue;
    if (!best || when(h.created) > when(best.created) || (when(h.created) === when(best.created) && Number(h.id) > Number(best.id))) best = h;
  }
  return best;
}

/** What every part asks: the settings, where a Jira key is in NextUp, and whether a change is the sync's own. */
type Pull = {
  settings: JiraSettings;
  index: ReturnType<typeof jiraIndex>;
  byId: ReadonlyMap<string, ReducedProject>;
  byEpic: ReadonlyMap<string, ReducedProject>;
  /** Does this project sync at all? */
  synced: (p: ReducedProject) => boolean;
  /** Did the integration account do this itself? */
  ours: (author: { accountId?: string } | null | undefined) => boolean;
};

export function planPull(input: PullInput): PullEvent[] {
  const pull = pullOf(input);
  const out = input.issues.flatMap((issue) => {
    const ref = pull.index.get(issue.key);
    if (ref?.stepId) return stepChanges(pull, issue, ref.projectId, ref.stepId);
    return !ref && input.settings.pullNewIssues ? newStep(pull, issue) : [];
  });
  return input.settings.pullComments ? [...out, ...newComments(pull, input)] : out;
}

function pullOf({ state, settings, account, enabledAt }: PullInput): Pull {
  const byEpic = new Map<string, ReducedProject>();
  for (const p of state.projects) {
    const k = epicKeyOf(p);
    if (k) byEpic.set(k, p);
  }
  return {
    settings, byEpic, index: jiraIndex(state), byId: new Map(state.projects.map((p) => [p.id, p])),
    synced: (p) => syncMode(p, settings, enabledAt ? enabledAt.getTime() : null) !== "off",
    ours: (author) => account !== null && author?.accountId === account.id,
  };
}

/** An issue that is a step already: its column and its text, where Jira's differ and the change is not the sync's own. */
function stepChanges(pull: Pull, issue: JiraIssue, projectId: string, stepId: string): PullEvent[] {
  const p = pull.byId.get(projectId);
  const step = p?.steps.find((s) => s.id === stepId);
  if (!p || !step || !pull.synced(p)) return [];
  return [...statusChange(pull, issue, p, step), ...summaryChange(pull, issue, p, step)];
}

function statusChange({ settings, ours }: Pull, issue: JiraIssue, p: ReducedProject, step: ReducedProject["steps"][number]): PullEvent[] {
  const { status } = issue.fields;
  if (sameState(step.column, status, settings)) return [];
  const h = latestChange(issue, "status");
  if (h && ours(h.author)) return [];
  return [{
    type: "project.step.moved", target: p.id,
    payload: { stepId: step.id, to: columnFor(status, settings, step.column), why: ellipsize(`Moved in Jira (${status.name})`, 500) },
    idemKey: `jira:${issue.key}:status:${h?.id ?? "init"}`,
  }];
}

function summaryChange({ ours }: Pull, issue: JiraIssue, p: ReducedProject, step: ReducedProject["steps"][number]): PullEvent[] {
  const h = latestChange(issue, "summary");
  const summary = summaryOf(issue.fields.summary ?? "");
  if (!h || ours(h.author) || !summary || summary === summaryOf(step.text)) return [];
  return [{
    type: "project.step.edited", target: p.id,
    payload: { stepId: step.id, text: ellipsize(summary, MAX_STEP_TEXT) },
    idemKey: `jira:${issue.key}:summary:${h.id}`,
  }];
}

/** An issue nobody knows, made in Jira under the epic of an open project: a new step of it. */
function newStep({ settings, byEpic, synced }: Pull, issue: JiraIssue): PullEvent[] {
  const { parent, labels, issuetype, status, summary } = issue.fields;
  const p = parent?.key ? byEpic.get(parent.key) : undefined;
  if (!p || !isOpenProject(p) || !synced(p)) return [];
  // Our own creations carry a nextup- label and are twinned by the runner, never added twice.
  if ((labels ?? []).some((l) => l.startsWith("nextup-"))) return [];
  if (issuetype.id === settings.epicTypeId || issuetype.subtask) return [];
  const stepId = `jira-${issue.key}`;
  if (p.steps.some((s) => s.id === stepId)) return [];
  const to = columnFor(status, settings, "todo");
  return [{
    type: "project.step.added", target: p.id,
    payload: {
      stepId, text: ellipsize(summaryOf(summary ?? "") || issue.key, MAX_STEP_TEXT), ...(to === "todo" || to === "blocked" ? {} : { to }),
      external: { system: "jira", key: issue.key, url: jiraIssueUrl(settings, issue.key) },
    },
    idemKey: `jira:added:${issue.key}`,
  }];
}

function newComments({ index, byId, synced, ours }: Pull, { comments, commentsSince }: PullInput): PullEvent[] {
  const since = commentsSince ? commentsSince.getTime() : 0;
  return Object.entries(comments).flatMap(([key, list]) => {
    const ref = index.get(key);
    const p = ref ? byId.get(ref.projectId) : undefined;
    if (!p || !synced(p)) return [];
    return list.filter((c) => !ours(c.author) && when(c.created) >= since).flatMap((c): PullEvent[] => {
      const text = adfToText(c.body);
      // No author: the project timeline names a person, Jira's commenter stays in Jira (works council).
      const payload = { text: ellipsize(`Jira ${key}: ${text}`, MAX_COMMENT) };
      return text ? [{ type: "project.commented", target: p.id, payload, idemKey: `jira:comment:${c.id}` }] : [];
    });
  });
}
