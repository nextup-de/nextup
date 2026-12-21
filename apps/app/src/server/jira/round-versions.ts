// The push half of a sync round for versions (plan JSY): milestones <-> Jira versions, and a step's fix versions
// (server/jira/round.ts). Not a "use server" module.
import { isSystemActor, syncIdemKey } from "@/features/integrations";
import { syncMode } from "@/features/integrations/jira/map";
import type { SeqEvent } from "@/features/integrations/jira/plan";
import { markerOf, MAX_VERSION_WRITES, planVersionPush, type HeldWrite, type VersionJob } from "@/features/integrations/jira/versions";
import { JiraError, type JiraSettings, type JiraVersion } from "@/features/integrations/jira/types";
import type { MilestoneSync, ReducedProject } from "@/features/projects/types";
import { append, endsRound, errorText, Refused, type Round } from "./round-shared";

type State = { projects: ReducedProject[] };
type Plan = ReturnType<typeof planVersionPush>;
type Outcome = Map<string, MilestoneSync | null>;

/** What the pull needs from the push half, and whether the push wrote anything. */
export type VersionPush = {
  wantVersions: boolean;
  /** The version list as the push left it; null when it was not read. */
  versionList: JiraVersion[] | null;
  /** What a person changed that is not in Jira yet (never overwritten by the pull). */
  versionPending: { milestones: string[]; steps: string[] };
  /** The push half could not read the versions, so it does not know what a person changed that Jira has not got yet. */
  versionsUnread: boolean;
  versionsWrote: boolean;
  marksWrote: boolean;
};

/**
 * What a milestone's write to Jira came to this round, as the mark the Milestones tool shows (plan JSY D24). `why` is a code the
 * screen words, never display text: `permission` (no Administer Projects), `cap` (over the round's budget), `refused` (Jira said
 * no for good), `owner` (the version is not marked for it any more), `retry` (anything else; the next round tries again).
 */
const heldMark = (h: HeldWrite): MilestoneSync => (h.why === "permission" ? { state: "failed", op: h.op, why: "permission" } : { state: "pending", op: h.op, why: "cap" });
function failedMark(op: MilestoneSync["op"], e: unknown): MilestoneSync {
  if (e instanceof Refused && /not marked for/.test(e.message)) return { state: "failed", op, why: "owner" };
  if (e instanceof JiraError && e.status >= 400 && e.status < 500 && e.status !== 429) return { state: "failed", op, why: "refused" };
  return { state: "pending", op, why: "retry" };
}
const sameMark = (a: MilestoneSync | null | undefined, b: MilestoneSync | null | undefined) =>
  (a ?? null) === (b ?? null) || (!!a && !!b && a.state === b.state && a.op === b.op && (a.why ?? "") === (b.why ?? ""));

const versionUrl = (s: Pick<JiraSettings, "siteUrl" | "projectKey">, id: string) => `${s.siteUrl.replace(/\/+$/, "")}/projects/${s.projectKey}/versions/${id}`;
const mkey = (projectId: string, milestoneId: string) => `${projectId}\u0000${milestoneId}`;

/**
 * Creates and adoptions first. A create that got through but whose link was not appended (a crash, a refused append) is found
 * again next round by its marker and adopted: never created twice. Returns how many creates were tried and whether one was written.
 */
async function createVersions(r: Round, plan: Plan, stateV: State, outcome: Outcome): Promise<{ created: number; wrote: boolean }> {
  const { api, settings } = r;
  const link = (job: Extract<VersionJob, { kind: "create" | "adopt" }>, id: string) =>
    append(r, {
      type: "project.milestone.edited", target: job.projectId,
      payload: { milestoneId: job.milestoneId, external: { system: "jira", key: id, url: versionUrl(settings, id), mode: "owned" } },
      idemKey: syncIdemKey("milestone.link", [job.projectId, job.milestoneId]),
    }, stateV);
  let created = 0;
  let wrote = false;
  for (const job of plan.jobs) {
    if (job.kind !== "create" && job.kind !== "adopt") continue;
    try {
      if (job.kind === "create") {
        created++;
        const made = await api.createVersion({ projectKey: settings.projectKey, name: job.name, description: job.description, startDate: job.startDate, releaseDate: job.releaseDate, released: job.released });
        r.wrote++;
        wrote = true;
        await link(job, made.id);
      } else {
        await link(job, job.version.id);
        wrote = true;
      }
      outcome.set(mkey(job.projectId, job.milestoneId), null);
    } catch (e) {
      if (endsRound(e)) throw e;
      r.warnings.push(`${job.kind} ${job.milestoneId}: ${errorText(e)}`);
      outcome.set(mkey(job.projectId, job.milestoneId), failedMark("create", e));
    }
  }
  return { created, wrote };
}

/** Edits, archives and fix versions, on the linked state and a fresh version list. Returns the milestones and steps that reached Jira, and whether anything was written to a version. */
async function writeVersionJobs(r: Round, plan: Plan, current: JiraVersion[], outcome: Outcome): Promise<{ doneM: Set<string>; doneS: Set<string>; wrote: boolean }> {
  const { api } = r;
  const owns = (job: Extract<VersionJob, { kind: "update" | "archive" }>): JiraVersion | null => {
    const v = current.find((x) => x.id === job.versionId);
    const mk = v ? markerOf(v.description) : null;
    // eslint-disable-next-line -- Jira-side warning for the admin, developer error (D9)
    if (!v || !mk || mk.projectId !== job.projectId || mk.milestoneId !== job.milestoneId) throw new Refused(`Jira version ${job.versionId} is not marked for ${job.milestoneId} any more; nothing is written.`);
    return v;
  };
  const doneM = new Set<string>();
  const doneS = new Set<string>();
  let wrote = false;
  for (const job of plan.jobs) {
    if (job.kind === "create" || job.kind === "adopt") continue;
    try {
      if (job.kind === "update") {
        owns(job);
        await api.updateVersion(job.versionId, job.patch);
        r.wrote++;
        wrote = true;
        doneM.add(job.milestoneId);
        outcome.set(mkey(job.projectId, job.milestoneId), null);
      } else if (job.kind === "archive") {
        if (owns(job)?.archived) continue;
        await api.updateVersion(job.versionId, { archived: true });
        r.wrote++;
        wrote = true;
      } else {
        const issue = await api.issue(job.issueKey);
        if (!issue) continue;
        const have = (issue.fields.fixVersions ?? []).map((v) => v.id);
        // The issue's other (foreign) versions stay; only this project's mapped ones are swapped for the milestone's.
        const next = have.filter((id) => !job.mappedVersionIds.includes(id));
        if (job.versionId !== null && !next.includes(job.versionId)) next.push(job.versionId);
        if (next.length === have.length && next.every((id) => have.includes(id))) continue;
        await api.setFixVersions(job.issueKey, next);
        r.wrote++;
      }
      if (job.kind === "fixVersion") doneS.add(job.stepId);
    } catch (e) {
      if (endsRound(e)) throw e;
      r.warnings.push(`${job.kind} ${"stepId" in job ? job.stepId : job.milestoneId}: ${errorText(e)}`);
      // Lost ownership and a permanent 4xx (a field or a version Jira refuses for good) are final, as for the issue jobs: warned and
      // dropped, so one bad edit never holds the cursor. 429, 5xx and a lost connection end the round above; anything else
      // (not a Jira answer at all) is retried from the cursor.
      const permanent = e instanceof Refused || (e instanceof JiraError && e.status >= 400 && e.status < 500 && e.status !== 429);
      if (!permanent) r.holdAt = Math.min(r.holdAt, job.seq);
      if (job.kind === "update") outcome.set(mkey(job.projectId, job.milestoneId), failedMark("update", e));
    }
  }
  return { doneM, doneS, wrote };
}

/**
 * Mark what did not reach Jira, and clear a mark that no longer holds: a pending one with nothing outstanding, a missing
 * permission that is not missing any more. A write Jira refused for good stays marked until a later write of it goes through.
 * Returns whether a mark was appended.
 */
async function markMilestones(r: Round, stateM: State, outcome: Outcome, enabledAtMs: number | null): Promise<boolean> {
  let marksWrote = false;
  for (const p of stateM.projects) {
    if (syncMode(p, r.settings, enabledAtMs) === "off") continue;
    for (const m of p.milestones) {
      const k = mkey(p.id, m.id);
      const stale = !!m.sync && (m.sync.state === "pending" || m.sync.why === "permission");
      const want = outcome.has(k) ? outcome.get(k)! : stale ? null : (m.sync ?? null);
      if (sameMark(want, m.sync)) continue;
      try {
        const tag = want ? `${want.state}-${want.op}-${want.why ?? ""}` : "clear";
        if (await append(r, { type: "project.milestone.edited", target: p.id, payload: { milestoneId: m.id, sync: want }, idemKey: syncIdemKey("milestone.sync", [p.id, m.id, String(p.history.length), tag]) }, stateM)) marksWrote = true;
      } catch (e) {
        r.warnings.push(`mark ${m.id}: ${errorText(e)}`);
      }
    }
  }
  return marksWrote;
}

/** Milestones to versions and steps to fix versions, for the projects that sync. `windowEvents`: the events since the cursor (none in the first round). */
export async function pushVersions(r: Round, state0: State, windowEvents: readonly SeqEvent[]): Promise<VersionPush> {
  const { api, store, settings, input } = r;
  const enabledAtMs = input.enabledAt ? input.enabledAt.getTime() : null;
  const syncing = state0.projects.filter((p) => syncMode(p, settings, enabledAtMs) !== "off");
  const personTouch = (e: SeqEvent) =>
    syncing.some((p) => p.id === e.target) && !isSystemActor(e.actor) && (e.type.startsWith("project.milestone.") || (e.type === "project.step.edited" && e.payload.milestoneId !== undefined));
  // Every round reads the versions of a syncing project that has milestones, even when no issue changed: Jira renames and releases
  // do not touch the issues (D22). Nothing at all for a company or a project that does not sync.
  const wantVersions = syncing.some((p) => p.milestones.length > 0 || (p.milestoneTombstones?.length ?? 0) > 0) || windowEvents.some(personTouch);
  const out: VersionPush = { wantVersions, versionList: null, versionPending: { milestones: [], steps: [] }, versionsUnread: false, versionsWrote: false, marksWrote: false };
  if (!wantVersions) return out;
  const earliest = (list: readonly SeqEvent[]) => (list.length ? Math.min(...list.map((e) => e.seq)) : Infinity);
  let versions: JiraVersion[] | null = null;
  try {
    versions = await api.versions(settings.projectKey);
  } catch (e) {
    if (endsRound(e)) throw e;
    r.warnings.push(`versions: ${errorText(e)}`);
    r.holdAt = Math.min(r.holdAt, earliest(windowEvents.filter(personTouch)));
    out.versionsUnread = true;
  }
  if (!versions) return out;
  out.versionList = versions;
  let administer = false;
  try {
    administer = (await api.permissions(settings.projectKey)).administer;
  } catch (e) {
    if (endsRound(e)) throw e;
    r.warnings.push(`versions: ${errorText(e)}`);
  }
  const opts = { enabledAt: input.enabledAt, clock: { mode: "workdays", calendar: input.calendar } as const, administer };
  let plan = planVersionPush(state0, versions, windowEvents, settings, opts);
  // Each milestone's outcome this round; a milestone not in here keeps its mark unless that mark no longer holds (markMilestones).
  const outcome: Outcome = new Map();
  for (const h of plan.held) if (h.op === "create") outcome.set(mkey(h.projectId, h.milestoneId), heldMark(h));
  let stateV = state0;
  let current = versions;
  const made = await createVersions(r, plan, stateV, outcome);
  out.versionsWrote = made.wrote;
  if (out.versionsWrote) {
    stateV = await store.state();
    current = await api.versions(settings.projectKey);
    // One write budget per round (D11): the creates above already spent part of it.
    plan = planVersionPush(stateV, current, windowEvents, settings, { ...opts, maxWrites: Math.max(0, MAX_VERSION_WRITES - made.created) });
  }
  out.versionList = current;
  out.versionPending = plan.pending;
  for (const h of plan.held) if (h.op === "update") outcome.set(mkey(h.projectId, h.milestoneId), heldMark(h));
  for (const w of plan.warnings) if (!r.warnings.includes(w)) r.warnings.push(w);
  if (plan.deferredSeq !== null) r.holdAt = Math.min(r.holdAt, plan.deferredSeq);
  const written = await writeVersionJobs(r, plan, current, outcome);
  if (written.wrote) out.versionsWrote = true;
  const stateM = out.versionsWrote ? await store.state() : stateV;
  out.marksWrote = await markMilestones(r, stateM, outcome, enabledAtMs);
  // What reached Jira (or was already there) is not pending any more; what is deferred or failed stays protected from the pull.
  out.versionPending = {
    milestones: out.versionPending.milestones.filter((id) => !written.doneM.has(id)),
    steps: out.versionPending.steps.filter((id) => !written.doneS.has(id)),
  };
  return out;
}
