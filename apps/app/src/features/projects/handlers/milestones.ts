// The plan's milestones: project.milestone.added and project.milestone.edited, with the Jira link only the sync may set.
import type { Milestone, MilestoneExternal, MilestoneSync } from "../types";
import type { ProjectHandler } from "./shared";

/** The Jira link of a milestone event, or null when it is not a well-formed one (plan JSY D9). */
function milestoneExternal(v: unknown): MilestoneExternal | null {
  if (typeof v !== "object" || v === null) return null;
  const x = v as Record<string, unknown>;
  const ok = x.system === "jira" && typeof x.key === "string" && x.key.length > 0 && x.key.length <= 100
    && typeof x.url === "string" && x.url.length <= 1000 && /^https?:\/\/[^\s]+$/i.test(x.url) && (x.mode === "owned" || x.mode === "imported");
  return ok ? { system: "jira", key: x.key as string, url: x.url as string, mode: x.mode as "owned" | "imported" } : null;
}

const SYNC_OPS: readonly string[] = ["create", "update", "archive", "fixVersion"];
/** A pending or failed write to Jira of a milestone event, or null (plan JSY D22). */
function milestoneSync(v: unknown): MilestoneSync | null {
  if (typeof v !== "object" || v === null) return null;
  const x = v as Record<string, unknown>;
  if ((x.state !== "pending" && x.state !== "failed") || typeof x.op !== "string" || !SYNC_OPS.includes(x.op)) return null;
  const why = typeof x.why === "string" && x.why.trim() ? x.why.trim().slice(0, 300) : undefined;
  return { state: x.state, op: x.op as MilestoneSync["op"], ...(why ? { why } : {}) };
}

const added: ProjectHandler = (p, { pl, bySync }) => {
  const id = pl.milestoneId;
  const title = pl.title?.trim();
  if (!id || !title || typeof pl.dueDay !== "number" || p.milestones.some((m) => m.id === id)) return;
  const startDay = typeof pl.startDay === "number" ? pl.startDay : null;
  const m: Milestone = { id, title, startDay, dueDay: pl.dueDay, note: pl.note?.trim() ?? "", shipped: false, shippedDay: null };
  // The Jira link and the pending write are the sync's alone (plan JSY D9, D20): from a person they are ignored.
  if (bySync) {
    const external = milestoneExternal(pl.external);
    if (external) m.external = external;
    const sync = milestoneSync(pl.sync);
    if (sync) m.sync = sync;
  }
  p.milestones.push(m);
};

const edited: ProjectHandler = (p, { pl, d, bySync }) => {
  const m = p.milestones.find((x) => x.id === pl.milestoneId);
  if (!m) return;
  if (pl.removed) {
    // A removed milestone leaves a tombstone: the sync archives an owned version from it and never imports it again (D22).
    p.milestoneTombstones = [...(p.milestoneTombstones ?? []), { id: m.id, title: m.title, external: m.external ?? null, day: d }];
    p.milestones = p.milestones.filter((x) => x !== m);
    p.steps.forEach((s) => { if (s.milestoneId === m.id) s.milestoneId = null; });
    return;
  }
  if (bySync) {
    // The link is set once and never replaced by another version or another mode (D20: lost ownership is never claimed back).
    const external = milestoneExternal(pl.external);
    if (external && !m.external) m.external = external;
    if (pl.sync === null) m.sync = null;
    else { const sync = milestoneSync(pl.sync); if (sync) m.sync = sync; }
  }
  // An imported milestone is a read-only view of a Jira version: a person's field edits are ignored (their steps are not).
  if (m.external?.mode === "imported" && !bySync) return;
  const title = pl.title?.trim();
  if (title) m.title = title;
  if (pl.startDay !== undefined) m.startDay = typeof pl.startDay === "number" ? pl.startDay : null;
  if (typeof pl.dueDay === "number") m.dueDay = pl.dueDay;
  if (pl.note !== undefined) m.note = pl.note.trim();
  if (typeof pl.shipped === "boolean" && pl.shipped !== m.shipped) { m.shipped = pl.shipped; m.shippedDay = pl.shipped ? d : null; }
};

export const MILESTONE_HANDLERS: [string, ProjectHandler][] = [
  ["project.milestone.added", added],
  ["project.milestone.edited", edited],
];
