// The pull half of a sync round (server/jira/round.ts): read what changed in Jira, then append it as the sync. Not a "use server" module.
import { epicKeyOf, jiraIndex, syncMode } from "@/features/integrations/jira/map";
import type { SeqEvent } from "@/features/integrations/jira/plan";
import { isIssueKey } from "@/features/integrations/jira/settings";
import { planPull, type PullEvent } from "@/features/integrations/jira/pull";
import { planVersionPull } from "@/features/integrations/jira/versions";
import type { JiraApi, JiraIssue, JiraVersion } from "@/features/integrations/jira/types";
import type { ReducedProject } from "@/features/projects/types";
import { errorText } from "@/lib/utils/errors";
import { append, endsRound, Refused, type Round } from "./round-shared";
import type { VersionPush } from "./round-versions";

type State = { projects: ReducedProject[] };
type Comments = Record<string, Awaited<ReturnType<JiraApi["comments"]>>>;

/** At most this many keys in one `key in (...)` query. */
const BATCH = 50;
const OVERLAP_MIN = 2;
const HOUR = 60 * 60_000;

const chunks = <T>(list: readonly T[], n: number): T[][] => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));

/** The issues changed in the window (with every linked one on a reconcile), and the comments of the linked ones among them. */
async function readIssues(r: Round, state1: State, events: readonly SeqEvent[]): Promise<{ seen: Map<string, JiraIssue>; comments: Comments; commentsSince: Date | null }> {
  const { api, settings, input } = r;
  const enabledAt = input.enabledAt ? input.enabledAt.getTime() : null;
  // A stored key that is no issue key (typed by hand) never reaches the query: it would change what is asked, or fail the whole round.
  const linked = [...jiraIndex(state1)].filter(([key, ref]) => {
    if (!isIssueKey(key)) return false;
    const p = state1.projects.find((x) => x.id === ref.projectId);
    return p && syncMode(p, settings, enabledAt) !== "off";
  }).map(([key]) => key);
  const epics = state1.projects.map(epicKeyOf).filter(isIssueKey);

  // A link made by a person since the last round is read now, however old the issue is.
  const fresh = events.filter((e) => e.type === "project.linked" && typeof e.payload.key === "string").map((e) => e.payload.key as string);
  const windowFrom = input.pulledAt ?? input.enabledAt ?? new Date(input.now.getTime() - 24 * HOUR);
  const minutes = Math.max(3, Math.ceil((input.now.getTime() - windowFrom.getTime()) / 60_000) + OVERLAP_MIN);

  const seen = new Map<string, JiraIssue>();
  const take = (list: readonly JiraIssue[]) => list.forEach((i) => seen.set(i.key, i));
  // eslint-disable-next-line -- JQL, Jira-side comment and developer error
  take(await api.search(`project = ${settings.projectKey} AND updated >= "-${minutes}m" ORDER BY updated ASC`, { changelog: true }));
  const everyKey = input.reconcile || input.pulledAt === null ? linked : fresh.filter((k) => linked.includes(k));
  for (const batch of chunks(everyKey, BATCH)) take(await api.search(`key in (${batch.join(",")})`, { changelog: true }));
  if (settings.pullNewIssues && (input.reconcile || input.pulledAt === null)) {
    for (const batch of chunks(epics, BATCH)) take(await api.search(`parent in (${batch.join(",")})`, { changelog: true }));
  }

  const commentsSince = settings.pullComments
    ? input.reconcile
      ? new Date(Math.max(input.enabledAt?.getTime() ?? 0, input.now.getTime() - HOUR - 5 * 60_000))
      : new Date(Math.max(input.enabledAt?.getTime() ?? 0, windowFrom.getTime() - OVERLAP_MIN * 60_000))
    : null;
  const comments: Comments = {};
  if (commentsSince) {
    const index = jiraIndex(state1);
    for (const issue of seen.values()) {
      if (!index.has(issue.key)) continue;
      if (issue.fields.updated && Date.parse(issue.fields.updated) < commentsSince.getTime()) continue;
      comments[issue.key] = await api.comments(issue.key);
    }
  }
  return { seen, comments, commentsSince };
}

/** Read the versions again after our own writes, so the pull sees Jira as the push left it. Null when not needed or not readable. */
async function readVersions(r: Round, pushed: VersionPush, seen: Map<string, JiraIssue>): Promise<JiraVersion[] | null> {
  const namesFixVersion = [...seen.values()].some((i) => (i.fields.fixVersions?.length ?? 0) > 0);
  let versionsNow: JiraVersion[] | null = null;
  // Without the push half's version list its pending set is empty, so reconciling now could overwrite a person's unpushed milestone
  // or step edit: the pull skips versions this round (issues, comments and the rest still pull) and the held cursor retries.
  if ((pushed.wantVersions || namesFixVersion) && !pushed.versionsUnread) {
    try {
      versionsNow = pushed.versionList && !pushed.versionsWrote ? pushed.versionList : await r.api.versions(r.settings.projectKey);
    } catch (e) {
      if (endsRound(e)) throw e;
      r.warnings.push(`versions: ${errorText(e)}`);
    }
  }
  return versionsNow;
}

/** Append, as the sync, what changed in Jira: the issues' events first, then the versions'. A refused event is warned and skipped. */
export async function pull(r: Round, state1: State, events: readonly SeqEvent[], pushed: VersionPush): Promise<void> {
  const { store, settings, input, account } = r;
  const { seen, comments, commentsSince } = await readIssues(r, state1, events);
  const versionsNow = await readVersions(r, pushed, seen);

  const planned: PullEvent[] = planPull({
    state: state1, settings, account, enabledAt: input.enabledAt, issues: [...seen.values()], comments, commentsSince,
  });
  for (const ev of planned) {
    try {
      await append(r, ev, state1);
    } catch (e) {
      if (!(e instanceof Refused)) throw e;
      r.warnings.push(`${ev.type} ${ev.target}: ${e.message}`);
    }
  }

  if (versionsNow) {
    // Every mapped milestone is compared with its version, whether or not an issue changed; what a person changed and Jira has not
    // got yet (versionPending) is left alone. A new milestone must be in the state before the events that name it are checked.
    const out = planVersionPull(state1, versionsNow, [...seen.values()], settings, { enabledAt: input.enabledAt, clock: { mode: "workdays", calendar: input.calendar }, pending: pushed.versionPending });
    for (const w of out.warnings) if (!r.warnings.includes(w)) r.warnings.push(w);
    let stateP = state1;
    for (const ev of out.events) {
      try {
        const added = await append(r, ev, stateP);
        if (added && ev.type === "project.milestone.added") stateP = await store.state();
      } catch (e) {
        if (!(e instanceof Refused)) throw e;
        r.warnings.push(`${ev.type} ${ev.target}: ${e.message}`);
      }
    }
  }
}
