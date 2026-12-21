// Forms and the requests sent through them: project.form.saved, project.form.answered, project.request.stepped,
// project.request.declined and project.request.reopened.
import type { CaseEventType } from "@/features/cases/events";
import type { ReducedProject, Request, Step } from "../types";
import { type ProjectHandler } from "./shared";
import { newStep } from "./steps";

/** The events that touch a step after it was made: a move, an edit, a comment, a checklist change, a link, a call for help. */
const STEP_TOUCH: ReadonlySet<CaseEventType> = new Set<CaseEventType>(["project.step.moved", "project.step.edited", "project.step.commented", "project.step.checklist", "project.linked", "project.help.asked"]);

/**
 * The step a stepped request made, while nobody has touched it since (REQ D4): still in the column it started in, never edited, moved,
 * commented or linked, and without a Jira key. Null when the request has no step or the step is no longer untouched.
 */
export function untouchedStepOf(p: ReducedProject, request: Request): Step | null {
  const step = request.stepId === null ? undefined : p.steps.find((x) => x.id === request.stepId);
  if (!step || step.external !== null || step.dropped || step.comments.length > 0 || step.checklist.length > 0) return null;
  const at = p.history.findLastIndex((e) => e.type === "project.request.stepped" && e.payload.requestId === request.id);
  if (at < 0) return null;
  const made = p.history[at].payload.step;
  if (typeof made !== "object" || made.column !== step.column) return null;
  return p.history.slice(at + 1).some((e) => STEP_TOUCH.has(e.type) && e.payload.stepId === step.id) ? null : step;
}

const formSaved: ProjectHandler = (p, { pl }) => {
  const title = pl.title?.trim();
  if (!pl.formId || !title || !Array.isArray(pl.fields) || pl.fields.length === 0) return;
  const fields = pl.fields.map((x) => ({ id: x.id, kind: x.kind, label: x.label.trim(), required: x.required === true, ...(x.kind === "choice" && x.options ? { options: x.options.map((o) => o.trim()) } : {}) }));
  const form = p.forms.find((x) => x.id === pl.formId);
  const rev = (form?.rev ?? 0) + 1;
  const next = { id: pl.formId, title, intro: pl.intro?.trim() ?? "", fields, shared: pl.shared === true, rev, revisions: [...(form?.revisions ?? []), { rev, fields }] };
  if (form) Object.assign(form, next); else p.forms.push(next);
};

const formAnswered: ProjectHandler = (p, { ev, pl, d, live }) => {
  const form = p.forms.find((x) => x.id === pl.formId);
  if (!form || !form.shared || !live || pl.formRev !== form.rev || !pl.requestId || p.requests.some((x) => x.id === pl.requestId)) return;
  const answers: Record<string, string> = {};
  for (const f of form.fields) { const v = pl.answers?.[f.id]; if (typeof v === "string" && v.trim()) answers[f.id] = v.trim(); }
  p.requests.push({ id: pl.requestId, formId: form.id, formRev: form.rev, answers, byUserId: ev.actorUserId ?? null, day: d, state: "new", stepId: null, why: null });
};

const stepped: ProjectHandler = (p, { ev, pl, d }) => {
  const r = p.requests.find((x) => x.id === pl.requestId);
  const a = typeof pl.step === "object" ? pl.step : undefined;
  const text = a?.text.trim();
  if (!r || r.state !== "new" || !a || !text || p.steps.some((s) => s.id === a.stepId)) return;
  p.steps.push(newStep(ev, d, { stepId: a.stepId, text, ownerUserId: a.ownerUserId, dueDay: a.dueDay, note: a.note, to: a.column }));
  r.state = "stepped";
  r.stepId = a.stepId;
};

const declined: ProjectHandler = (p, { pl }) => {
  const r = p.requests.find((x) => x.id === pl.requestId);
  const why = pl.why?.trim();
  if (!r || r.state !== "new" || !why) return;
  r.state = "declined";
  r.why = why;
};

const reopened: ProjectHandler = (p, { pl }) => {
  const r = p.requests.find((x) => x.id === pl.requestId);
  if (!r || r.state === "new") return;
  if (r.state === "stepped") {
    const step = untouchedStepOf(p, r);
    if (!step) return;
    p.steps = p.steps.filter((x) => x !== step);
  }
  r.state = "new";
  r.why = null;
  r.stepId = null;
};

export const REQUEST_HANDLERS: [string, ProjectHandler][] = [
  ["project.form.saved", formSaved],
  ["project.form.answered", formAnswered],
  ["project.request.stepped", stepped],
  ["project.request.declined", declined],
  ["project.request.reopened", reopened],
];
