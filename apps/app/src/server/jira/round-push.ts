// The push half of a sync round for issues (server/jira/round.ts): epics, step issues, moves, summaries and removals planned by
// features/integrations/jira/plan, run one by one. Not a "use server" module.
import { summaryOf } from "@/features/integrations/jira/map";
import { jiraIssueUrl, REMOVED_LABEL } from "@/features/integrations/jira/settings";
import { pickTransition, sameState } from "@/features/integrations/jira/status";
import { JiraError, type Job } from "@/features/integrations/jira/types";
import type { ReducedProject, StepColumn } from "@/features/projects/types";
import { errorText } from "@/lib/utils/errors";
import { append, endsRound, Refused, type Round } from "./round-shared";

const quote = (s: string) => `"${s.replace(/["\\]/g, "")}"`;

/** Find the issue a repeat would otherwise duplicate: our label on it. */
async function adopt(r: Round, label: string): Promise<string | null> {
  // eslint-disable-next-line -- JQL, Jira-side comment and developer error
  const found = await r.api.search(`project = ${r.settings.projectKey} AND labels = ${quote(label)} ORDER BY created ASC`);
  return found[0]?.key ?? null;
}

async function moveIssue(r: Round, key: string, to: StepColumn): Promise<void> {
  const { api, settings } = r;
  for (let hop = 0; hop < 3; hop++) {
    const issue = await api.issue(key);
    if (!issue) return; // deleted in Jira: nothing to move
    if (sameState(to, issue.fields.status, settings)) return;
    const pick = pickTransition(await api.transitions(key), to, settings, issue.fields.status);
    if (!pick) throw new Refused(`${key} cannot move to ${to} from "${issue.fields.status.name}": the workflow has no such transition.`);
    await api.transition(key, pick.transition.id);
    r.wrote++;
    if (pick.final) return;
  }
  throw new Refused(`${key} did not reach ${to} after three moves.`);
}

async function run(r: Round, job: Job, state0: { projects: ReducedProject[] }, epicKeys: Map<string, string>): Promise<void> {
  const { api, settings } = r;
  switch (job.kind) {
    case "epic": {
      let key = await adopt(r, job.label);
      if (!key) {
        key = (await api.createIssue({ typeId: settings.epicTypeId, summary: job.title, parentKey: null, labels: [job.label] })).key;
        r.wrote++;
      }
      epicKeys.set(job.projectId, key);
      await append(r, { type: "project.linked", target: job.projectId, payload: { system: "jira", key, url: jiraIssueUrl(settings, key) }, idemKey: job.idemKey }, state0);
      return;
    }
    case "issue": {
      const epicKey = job.epicKey ?? epicKeys.get(job.projectId) ?? null;
      // eslint-disable-next-line -- JQL, Jira-side comment and developer error
      if (!epicKey) throw new Refused(`No epic for ${job.projectId} yet, so ${job.stepId} waits.`);
      let key = await adopt(r, job.label);
      if (!key) {
        key = (await api.createIssue({ typeId: settings.stepTypeId, summary: job.summary, parentKey: epicKey, labels: [job.label] })).key;
        r.wrote++;
      }
      await append(r, { type: "project.linked", target: job.projectId, payload: { system: "jira", key, url: jiraIssueUrl(settings, key), stepId: job.stepId }, idemKey: job.idemKey }, state0);
      // A new issue starts in the first status; a step already on another column catches up now.
      const step = state0.projects.find((p) => p.id === job.projectId)?.steps.find((s) => s.id === job.stepId);
      if (step && step.column !== "todo") await moveIssue(r, key, step.column);
      return;
    }
    case "transition":
      return moveIssue(r, job.issueKey, job.to);
    case "summary": {
      const issue = await api.issue(job.issueKey);
      if (!issue || summaryOf(issue.fields.summary ?? "") === job.summary) return;
      await api.setSummary(job.issueKey, job.summary);
      r.wrote++;
      return;
    }
    case "remove": {
      const issue = await api.issue(job.issueKey);
      if (!issue || (issue.fields.labels ?? []).includes(REMOVED_LABEL)) return;
      await api.addLabel(job.issueKey, REMOVED_LABEL);
      // eslint-disable-next-line -- JQL, Jira-side comment and developer error
      await api.addComment(job.issueKey, "This step was removed from the board in NextUp. The issue is left here; close it if it is no longer needed.");
      r.wrote += 2;
      return;
    }
  }
}

/** Run the planned issue jobs in order. A job that fails without ending the round is warned; a move, an edit or a removal holds the cursor. */
export async function pushIssues(r: Round, jobs: readonly Job[], state0: { projects: ReducedProject[] }): Promise<void> {
  const epicKeys = new Map<string, string>();
  for (const job of jobs) {
    try {
      await run(r, job, state0, epicKeys);
    } catch (e) {
      if (endsRound(e)) throw e;
      const why = errorText(e);
      r.warnings.push(`${job.kind} ${"stepId" in job ? job.stepId : job.projectId}: ${why}`);
      // A create is planned again from the state next round and does not need the cursor. A move,
      // an edit or a removal is remembered by it - unless Jira refused it for good, when repeating is pointless.
      if ((job.kind === "transition" || job.kind === "summary" || job.kind === "remove") && !(e instanceof Refused) && !(e instanceof JiraError && e.status >= 400)) {
        r.holdAt = Math.min(r.holdAt, job.seq);
      }
    }
  }
}
