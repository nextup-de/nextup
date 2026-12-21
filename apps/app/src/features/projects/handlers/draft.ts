// Setting a draft up until it starts: project.template, project.goal, project.renamed, project.start.moved, project.baseline,
// project.baseline.confirmed and project.started.
import { templateStepId, templateSteps } from "@/features/templates/library";
import { revisionMatches } from "../result";
import { factsOf, touchedSteps, type ProjectHandler } from "./shared";

const template: ProjectHandler = (p, { ev, pl, d, live }) => {
  if (!p.draft || p.startedDay !== null || !live) return;
  const key = typeof pl.key === "string" ? pl.key : "";
  const version = typeof pl.version === "number" ? pl.version : 0;
  const steps = templateSteps(key, version);
  if (steps.length === 0) return;
  const f = factsOf(p);
  // Steps of the old template nobody touched go; touched ones stay (Q5.5).
  const old = p.template;
  if (old) p.steps = p.steps.filter((x) => !x.id.startsWith(`t:${old.key}:${old.version}:`) || touchedSteps.has(x));
  steps.forEach((t, i) => {
    const id = templateStepId(key, version, i);
    if (p.steps.some((x) => x.id === id)) return;
    p.steps.push({
      checklist: [], comments: [], waitingOn: null,
      id, text: t.text, owner: null, ownerUserId: null, dueDay: f.takenDay === null ? null : f.takenDay + t.day, column: "todo", why: "", note: "",
      addedDay: d, by: ev.actor, byUserId: ev.actorUserId ?? null, movedDay: d, startedDay: null, doneDay: null, external: null, role: t.role, dropped: null,
    });
  });
  p.template = { key, version };
  const title = pl.title?.trim();
  if (title) p.title = title;
};

const goal: ProjectHandler = (p, { pl, live }) => {
  if (!p.draft || p.startedDay !== null || !live) return;
  const goal = pl.goal?.trim();
  const doneWhen = pl.doneWhen?.trim();
  if (!goal || !doneWhen) return;
  p.goal = { goal, doneWhen, doneBy: typeof pl.doneBy === "number" ? pl.doneBy : null, brief: pl.brief?.trim() ?? "" };
};

const renamed: ProjectHandler = (p, { pl, live }) => {
  const title = pl.title?.trim();
  if (!p.draft || p.startedDay !== null || !live || !title) return;
  p.title = title;
};

const startMoved: ProjectHandler = (p, { pl, live }) => {
  const f = factsOf(p);
  if (!p.draft || p.startedDay !== null || !live || p.leadState !== "taken" || typeof pl.dueDay !== "number") return;
  f.movedStart = pl.dueDay;
  f.movedAt = p.history.length;
  p.startDay = pl.dueDay;
};

const baseline: ProjectHandler = (p, { ev, pl, d, live }) => {
  if (p.startedDay !== null || !live) return; // taken before the start, never after
  if (pl.none) p.baseline = { none: true, why: pl.why ?? "", day: d, by: ev.actor, byUserId: ev.actorUserId ?? null, eventId: ev.id, confirmed: null };
  else if (typeof pl.value === "number" && Number.isFinite(pl.value) && pl.metric)
    p.baseline = { none: false, metric: pl.metric, unit: pl.unit ?? "", value: pl.value, better: pl.better === "up" ? "up" : "down", source: typeof pl.source === "string" ? pl.source : "", day: d, by: ev.actor, byUserId: ev.actorUserId ?? null, eventId: ev.id, confirmed: null };
};

const baselineConfirmed: ProjectHandler = (p, { ev, pl, d, live }) => {
  // A second person confirms the number that stands (RES D16): the one named, while the project has not started. A new baseline cleared the confirmation.
  const b = p.baseline;
  if (!b || b.none || b.confirmed || p.startedDay !== null || !live || !revisionMatches(pl.baselineEventId, b.eventId)) return;
  b.confirmed = { byUserId: ev.actorUserId ?? null, day: d };
};

const started: ProjectHandler = (p, { d, live }) => {
  // A draft that waits for its approval does not start (plan GAT, D21); the server refuses it too.
  if (p.baseline && p.startedDay === null && live && !(p.waitsForApproval ?? false)) p.startedDay = d;
};

export const DRAFT_HANDLERS: [string, ProjectHandler][] = [
  ["project.template", template],
  ["project.goal", goal],
  ["project.renamed", renamed],
  ["project.start.moved", startMoved],
  ["project.baseline", baseline],
  ["project.baseline.confirmed", baselineConfirmed],
  ["project.started", started],
];
