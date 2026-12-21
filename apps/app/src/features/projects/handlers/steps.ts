// The board: project.step.added, project.step.moved, project.step.checklist, project.step.commented, project.step.edited,
// project.help.asked and project.linked.
import type { CaseEvent, EventPayload } from "@/features/cases/events";
import type { ReducedProject, Step, StepColumn } from "../types";
import { STEP_COLUMNS } from "../types";
import { touchedSteps, type ProjectHandler } from "./shared";

const isColumn = (s: unknown): s is StepColumn => typeof s === "string" && (STEP_COLUMNS as readonly string[]).includes(s);

/** Put a step right above `before` (when that is another step), else after every other step. */
function placeStep(p: ReducedProject, stepId: string, before: string | null): void {
  const k = p.steps.findIndex((x) => x.id === stepId);
  if (k < 0) return;
  const [s] = p.steps.splice(k, 1);
  const at = before && before !== stepId ? p.steps.findIndex((x) => x.id === before) : -1;
  if (at < 0) p.steps.push(s);
  else p.steps.splice(at, 0, s);
}

/** The step a project.step.added (or a stepped request) puts on the board: any column but Blocked, which needs its reason, so it is a move. */
export function newStep(ev: CaseEvent, d: number, a: { stepId: string; text: string; owner?: string; ownerUserId?: string | null; dueDay?: number | null; note?: string; to?: unknown; external?: EventPayload["external"] }): Step {
  const column: StepColumn = isColumn(a.to) && a.to !== "blocked" ? a.to : "todo";
  return {
    checklist: [], comments: [], waitingOn: null,
    id: a.stepId, text: a.text, owner: a.owner?.trim() || null, ownerUserId: a.ownerUserId ?? null, dueDay: typeof a.dueDay === "number" ? a.dueDay : null,
    column, why: "", note: a.note?.trim() ?? "", addedDay: d, by: ev.actor, byUserId: ev.actorUserId ?? null, movedDay: d,
    startedDay: column === "todo" ? null : d, doneDay: column === "done" ? d : null,
    external: a.external?.system && a.external.key ? { system: a.external.system, key: a.external.key, url: a.external.url } : null, dropped: null,
  };
}

const added: ProjectHandler = (p, { ev, pl, d }) => {
  const stepId = pl.stepId;
  const text = pl.text?.trim();
  if (!stepId || !text || p.steps.some((s) => s.id === stepId)) return;
  // A card can start in any column but Blocked (that one needs its reason, so it is a move).
  p.steps.push(newStep(ev, d, { stepId, text, owner: pl.owner, ownerUserId: pl.ownerUserId, dueDay: pl.dueDay, note: pl.note, to: pl.to, external: pl.external }));
};

const moved: ProjectHandler = (p, { pl, d }) => {
  const s = p.steps.find((x) => x.id === pl.stepId);
  if (!s || !isColumn(pl.to)) return;
  touchedSteps.add(s);
  const changed = s.column !== pl.to;
  s.column = pl.to;
  if (s.column !== "blocked") s.waitingOn = null;
  else if (pl.waitingOn) {
    const w = pl.waitingOn;
    s.waitingOn = w.kind === "person" ? { kind: w.kind, userId: w.userId ?? null, name: null }
      : w.kind === "outside" ? { kind: w.kind, userId: null, name: w.name?.trim() ?? null }
      : { kind: "nobody", userId: null, name: null };
  } else if (changed) s.waitingOn = null;
  // A reorder inside the column keeps its day (and, without a new one, its reason).
  s.why = pl.why ?? (changed ? "" : s.why);
  if (changed) s.movedDay = d;
  if (pl.to !== "todo" && s.startedDay === null) s.startedDay = d;
  s.doneDay = pl.to === "done" ? (changed || s.doneDay === null ? d : s.doneDay) : null;
  // The board's order is the steps' order: a card lands above `before`, or at the bottom of its new
  // column. A move that names no place and keeps the column (a connector repeating a status) stays put.
  if (pl.before !== undefined || changed) placeStep(p, s.id, pl.before ?? null);
};

const checklist: ProjectHandler = (p, { pl, live }) => {
  const s = p.steps.find((x) => x.id === pl.stepId);
  if (!s || !live || p.reward !== null || !pl.itemId) return;
  const item = s.checklist.find((x) => x.id === pl.itemId);
  const text = pl.text?.trim();
  if (pl.op === "add") {
    if (item || s.checklist.length >= 30 || !text || text.length > 200) return;
    s.checklist.push({ id: pl.itemId, text, done: pl.done ?? false });
  } else {
    if (!item) return;
    if (pl.op === "edit" && text && text.length <= 200) item.text = text;
    else if (pl.op === "toggle" && typeof pl.done === "boolean") item.done = pl.done;
    else if (pl.op === "remove") s.checklist = s.checklist.filter((x) => x !== item);
    else return;
  }
  touchedSteps.add(s);
};

const commented: ProjectHandler = (p, { ev, pl, d, live }) => {
  const s = p.steps.find((x) => x.id === pl.stepId);
  const text = pl.text?.trim();
  if (!s || !live || p.reward !== null || !text || text.length > 2000 || s.comments.some((x) => x.id === ev.id)) return;
  if (pl.replyTo != null && !s.comments.some((x) => x.id === pl.replyTo)) return;
  s.comments.push({ id: ev.id, text, byUserId: ev.actorUserId ?? null, by: ev.actor, day: d, replyTo: pl.replyTo ?? null });
  touchedSteps.add(s);
};

const edited: ProjectHandler = (p, { pl }) => {
  const s = p.steps.find((x) => x.id === pl.stepId);
  if (!s) return;
  if (pl.removed) { p.steps = p.steps.filter((x) => x !== s); return; }
  touchedSteps.add(s);
  const text = pl.text?.trim();
  if (text) s.text = text;
  if (pl.owner !== undefined) s.owner = pl.owner.trim() || null;
  if (pl.ownerUserId !== undefined) s.ownerUserId = pl.ownerUserId;
  if (pl.dueDay !== undefined) s.dueDay = typeof pl.dueDay === "number" ? pl.dueDay : null;
  if (pl.note !== undefined) s.note = pl.note.trim();
  if (pl.startDay !== undefined) s.startDay = typeof pl.startDay === "number" ? pl.startDay : null;
  if (pl.milestoneId !== undefined) s.milestoneId = pl.milestoneId !== null && p.milestones.some((m) => m.id === pl.milestoneId) ? pl.milestoneId : null;
};

const helpAsked: ProjectHandler = (p, { ev, pl, d, live }) => {
  // 'Ask the sponsor' (RES D19): a step still to do on a running project. The sponsor is the addressee; without one the role is filled in by finishProjects.
  const s = p.steps.find((x) => x.id === pl.stepId);
  const text = pl.text?.trim();
  if (!s || !text || s.column === "done" || s.dropped || p.startedDay === null || p.doneDay !== null || !live) return;
  const toUserId = p.sponsorUserId !== null && p.sponsorUserId !== p.leadUserId ? p.sponsorUserId : null;
  p.helpAsks.push({ id: ev.id, stepId: s.id, text, day: d, byUserId: ev.actorUserId ?? null, toUserId, toRoleId: null, answeredDay: null });
};

const linked: ProjectHandler = (p, { pl, d }) => {
  // Only http(s) ever becomes an address on the page (the permissions refuse the rest too).
  const url = pl.url && /^https?:\/\//i.test(pl.url) ? pl.url : "";
  if (!url && !pl.key) return;
  const stepId = pl.stepId ?? null;
  p.links.push({ system: pl.system ?? "url", url, key: pl.key ?? "", stepId, day: d });
  const s = stepId ? p.steps.find((x) => x.id === stepId) : undefined;
  if (s && pl.key) { s.external = { system: pl.system ?? "url", key: pl.key, url: url || undefined }; touchedSteps.add(s); }
};

export const STEP_HANDLERS: [string, ProjectHandler][] = [
  ["project.step.added", added],
  ["project.step.moved", moved],
  ["project.step.checklist", checklist],
  ["project.step.commented", commented],
  ["project.step.edited", edited],
  ["project.help.asked", helpAsked],
  ["project.linked", linked],
];
