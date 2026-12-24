// What is wrong with the payload of a project event a connector or the Jira sync sends, or null. Shape only: whether it fits the
// company's state is maySystemAppend's to say (index.ts). One function per event, each a list of facts and the sentence for the first that fails.
import { isProjectId } from "@/features/projects/permissions";
import { STEP_COLUMNS } from "@/features/projects/types";
import { isTemplateStepId } from "@/features/templates/library";

type Payload = Record<string, unknown>;
/** Who sends it: the public API, or the in-app Jira sync, which may do a little more. */
export type Via = "api" | "sync";

/** The tools a project can link to (docs/plans/2026-10-15_idea-to-project.md, step 6). */
const LINK_SYSTEMS = ["jira", "azure", "planner", "teams", "sharepoint", "polarion", "codebeamer", "url"] as const;

/** A step that is already on the board: one a person or connector minted (isProjectId), or one a template put there (t:quick-win:1:0). */
const isStepRef = (v: unknown): v is string => isProjectId(v) || isTemplateStepId(v);
const words = (v: unknown, max: number): v is string => typeof v === "string" && v.trim().length > 0 && v.length <= max;
// Links end up as <a href> on the board, so only http(s) - never javascript: or data:.
const webUrl = (v: unknown): v is string => typeof v === "string" && v.length <= 1000 && /^https?:\/\/[^\s]+$/i.test(v);
const isObject = (v: unknown): v is Payload => typeof v === "object" && v !== null && !Array.isArray(v);
const oneOf = (list: readonly unknown[], v: unknown) => list.includes(v);

/** The facts each sentence is built from. */
export function projectPayloadProblem(type: string, p: Payload, via: Via): string | null {
  switch (type) {
    case "project.step.added":
      return stepAddedProblem(p);
    case "project.step.moved":
      return stepMovedProblem(p);
    case "project.step.edited":
      return stepEditedProblem(p, via);
    case "project.linked":
      return linkedProblem(p);
    case "project.milestone.added":
    case "project.milestone.edited":
      return milestoneProblem(type, p);
    case "project.commented":
      return words(p.text, 2000) ? null : "project.commented needs payload.text (up to 2000 characters).";
    default:
      return null;
  }
}

function stepAddedProblem(p: Payload): string | null {
  if (!isProjectId(p.stepId)) return "project.step.added needs payload.stepId (letters, digits, - and _).";
  if (!words(p.text, 500)) return "project.step.added needs payload.text (up to 500 characters).";
  if (p.owner !== undefined && !words(p.owner, 120)) return "payload.owner must be a name.";
  if (p.dueDay !== undefined && !Number.isInteger(p.dueDay)) return "payload.dueDay must be a whole day number.";
  return p.external === undefined ? null : stepSourceProblem(p.external);
}

/** Where a step came from in the other tool. */
function stepSourceProblem(x: unknown): string | null {
  if (!isObject(x) || !words(x.system, 40) || !words(x.key, 100)) return "payload.external must be { system, key, url? }.";
  return x.url === undefined || webUrl(x.url) ? null : "payload.external.url must be an http(s) address.";
}

function stepMovedProblem(p: Payload): string | null {
  if (!isStepRef(p.stepId)) return "project.step.moved needs payload.stepId.";
  if (!oneOf(STEP_COLUMNS, p.to)) return `payload.to must be one of ${STEP_COLUMNS.join(", ")}.`;
  return p.why === undefined || words(p.why, 500) ? null : "payload.why must be text.";
}

/**
 * Text only. Owner, due day, details and removal are people's: a connector never reassigns or deletes.
 * The Jira sync may also set the step's milestone: a fix version changed in Jira.
 */
function stepEditedProblem(p: Payload, via: Via): string | null {
  if (!isStepRef(p.stepId)) return "project.step.edited needs payload.stepId.";
  const sync = via === "sync";
  const allowed = sync ? ["stepId", "text", "milestoneId"] : ["stepId", "text"];
  const extra = Object.keys(p).filter((k) => !allowed.includes(k));
  if (extra.length) return `A system actor may only change a step's ${sync ? "text and milestone" : "text"}, not ${extra.join(", ")}.`;
  if (sync && p.milestoneId !== undefined) {
    if (p.milestoneId !== null && !isProjectId(p.milestoneId)) return "payload.milestoneId must be a milestone id or null.";
    if (p.text === undefined) return null;
  }
  return words(p.text, 500) ? null : "project.step.edited needs payload.text (up to 500 characters).";
}

function linkedProblem(p: Payload): string | null {
  if (!oneOf(LINK_SYSTEMS, p.system)) return `payload.system must be one of ${LINK_SYSTEMS.join(", ")}.`;
  if (!webUrl(p.url)) return "project.linked needs payload.url, an http(s) address.";
  if (p.key !== undefined && !words(p.key, 100)) return "payload.key must be text.";
  return p.stepId === undefined || isStepRef(p.stepId) ? null : "payload.stepId is not a step id.";
}

const FIELDS_ADDED = ["milestoneId", "title", "startDay", "dueDay", "note", "external", "sync"];
const FIELDS_EDITED = ["milestoneId", "title", "startDay", "dueDay", "note", "shipped", "removed", "external", "sync"];

/** A milestone event the sync sends. */
function milestoneProblem(type: "project.milestone.added" | "project.milestone.edited", p: Payload): string | null {
  const added = type === "project.milestone.added";
  const extra = Object.keys(p).filter((k) => !(added ? FIELDS_ADDED : FIELDS_EDITED).includes(k));
  if (extra.length) return `${type} may not carry ${extra.join(", ")}.`;
  if (!isProjectId(p.milestoneId)) return `${type} needs payload.milestoneId (letters, digits, - and _, up to 64).`;
  // A new milestone needs its title and its due day; an edit names only what changes.
  if ((added || p.title !== undefined) && !words(p.title, 80)) return "payload.title must be 1-80 characters.";
  if ((added || p.dueDay !== undefined) && !Number.isInteger(p.dueDay)) return "payload.dueDay must be a whole day number.";
  return startDayProblem(p)
    ?? milestoneTextProblem(p)
    ?? (p.external === undefined ? null : jiraVersionProblem(p.external))
    ?? (p.sync === undefined || p.sync === null ? null : pendingWriteProblem(p.sync));
}

function startDayProblem({ startDay, dueDay }: Payload): string | null {
  if (startDay !== undefined && startDay !== null && !Number.isInteger(startDay)) return "payload.startDay must be a whole day number or null.";
  const wrongOrder = typeof startDay === "number" && typeof dueDay === "number" && startDay > dueDay;
  return wrongOrder ? "payload.startDay may not be after payload.dueDay." : null;
}

function milestoneTextProblem({ note, shipped, removed }: Payload): string | null {
  if (note !== undefined && (typeof note !== "string" || note.length > 1000)) return "payload.note must be text of up to 1000 characters.";
  if (shipped !== undefined && typeof shipped !== "boolean") return "payload.shipped must be true or false.";
  return removed !== undefined && typeof removed !== "boolean" ? "payload.removed must be true or false." : null;
}

/** The Jira version a milestone is linked to. */
function jiraVersionProblem(x: unknown): string | null {
  const good = isObject(x) && x.system === "jira" && words(x.key, 100) && webUrl(x.url) && oneOf(["owned", "imported"], x.mode);
  return good ? null : 'payload.external must be { system: "jira", key, url, mode: "owned" | "imported" }.';
}

/** The write to Jira that is still under way or failed. */
function pendingWriteProblem(y: unknown): string | null {
  const good = isObject(y) && oneOf(["pending", "failed"], y.state) && oneOf(["create", "update", "archive", "fixVersion"], y.op)
    && (y.why === undefined || words(y.why, 300));
  return good ? null : 'payload.sync must be { state: "pending" | "failed", op, why? } or null.';
}
