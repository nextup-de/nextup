// The agent's state, reduced from the log: which projects have the agent on, what it suggested and what became of
// each suggestion, the planning drafts per case, and where the daily run stands. Pure: a log and the reduced state in, a state out; the case
// and project reducers know nothing of agent events and ignore them. Never imports a server module.
import type { CaseEvent, EventLog } from "@/features/cases/events";
import type { State } from "@/features/cases/reducer";
import { TEMPLATES } from "@/features/templates/library";
import type { AgentProject, AgentState, AgentSuggestion, AgentSuggestionKind } from "./types";
import { FINISHED_OUTCOMES } from "./types";

const KINDS: readonly AgentSuggestionKind[] = ["unblock", "report", "plan"];
const isKind = (k: unknown): k is AgentSuggestionKind => KINDS.includes(k as AgentSuggestionKind);

/** The template versions by key, as library.ts has them; a test passes its own map to preset the agent without changing the library. */
export type TemplateMap = Record<string, readonly { version: number; agent?: boolean }[]>;

/** Does the template the project was set up from switch the agent on? */
const presetOf = (template: { key: string; version: number } | null, templates: TemplateMap): boolean =>
  template !== null && templates[template.key]?.find((t) => t.version === template.version)?.agent === true;

export function agentStateOf(log: EventLog, state: State, templates: TemplateMap = TEMPLATES): AgentState {
  const projects: Record<string, AgentProject> = {};
  for (const p of state.projects) {
    projects[p.id] = { projectId: p.id, on: presetOf(p.template, templates), preset: presetOf(p.template, templates), suggestions: [], lastRun: null };
  }
  const caseIds = new Set(state.cases.map((c) => c.id));
  const out: AgentState = { projects, plans: {}, lastRunDay: null };

  for (const ev of log.events) {
    const project = ev.target !== null ? projects[ev.target] : undefined;
    switch (ev.type) {
      case "agent.switched": if (project) switched(project, ev); break;
      case "agent.suggested": if (project) suggested(project, ev); break;
      case "agent.accepted": accepted(openSuggestion(project, ev), ev); break;
      case "agent.dismissed": dismissed(openSuggestion(project, ev), ev); break;
      case "agent.planned": planned(out, caseIds, ev); break;
      case "agent.ran": ran(out, ev); break;
      default: break;
    }
  }
  return out;
}

function switched(project: AgentProject, { payload }: CaseEvent) {
  if (typeof payload.on !== "boolean") return;
  project.on = payload.on;
  project.preset = false;
}

function suggested(project: AgentProject, ev: CaseEvent) {
  const pl = ev.payload;
  if (!isKind(pl.suggestionKind) || typeof pl.textId !== "string") return;
  project.suggestions.push({
    id: ev.id, projectId: project.projectId, kind: pl.suggestionKind, day: ev.day, textId: pl.textId, ridesOn: pl.ridesOn ?? null,
    stepId: pl.stepId ?? null, week: typeof pl.week === "number" ? pl.week : null, refs: Array.isArray(pl.refs) ? pl.refs.slice(0, 10) : [],
    status: "open", answeredDay: null, answeredByUserId: null, edited: false, why: null,
    subjectKey: pl.subjectKey ?? null, inputMark: pl.inputMark ?? null, followUpId: null,
  });
}

/** The suggestion an answer is about. One that is unknown, or answered already, is none: the first answer stands. */
function openSuggestion(project: AgentProject | undefined, { payload }: CaseEvent): AgentSuggestion | null {
  const id: unknown = payload.suggestionId;
  const s = typeof id === "string" ? project?.suggestions.find((x) => x.id === id) : undefined;
  return s?.status === "open" ? s : null;
}

function accepted(s: AgentSuggestion | null, ev: CaseEvent) {
  if (!s) return;
  s.status = "accepted";
  s.answeredDay = ev.day;
  s.answeredByUserId = ev.actorUserId ?? null;
  s.edited = ev.payload.edited === true;
  s.followUpId = ev.payload.followUpId ?? null;
}

function dismissed(s: AgentSuggestion | null, ev: CaseEvent) {
  if (!s) return;
  // Only the system's own dismissal is an expiry; a person who writes the word has dismissed it.
  const expired = ev.actorUserId == null && ev.payload.why === "expired";
  s.status = expired ? "expired" : "dismissed";
  s.answeredDay = ev.day;
  s.answeredByUserId = ev.actorUserId ?? null;
  s.why = ev.payload.why ?? null;
}

function planned(out: AgentState, caseIds: ReadonlySet<string>, { id, target, day, payload, actorUserId }: CaseEvent) {
  if (target === null || !caseIds.has(target) || typeof payload.textId !== "string") return;
  (out.plans[target] ??= []).push({ id, caseId: target, day, textId: payload.textId, byUserId: actorUserId ?? null });
}

function ran(out: AgentState, { day, payload }: CaseEvent) {
  const runDay = typeof payload.runDay === "number" ? payload.runDay : day;
  out.lastRunDay = out.lastRunDay === null ? runDay : Math.max(out.lastRunDay, runDay);
  // The counts are a summary. Only a project's own entry, and only one that finished, moves that project's watermark.
  for (const r of Array.isArray(payload.projectRuns) ? payload.projectRuns : []) {
    const project = out.projects[r.projectId];
    if (project && FINISHED_OUTCOMES.includes(r.outcome)) project.lastRun = { runDay, inputMark: r.inputMark, outcome: r.outcome };
  }
}
