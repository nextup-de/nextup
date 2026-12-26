// Request files: ask project members for files in this folder. It creates the steps, one per person or one
// shared, and links the folder to each. No external or anonymous upload link. Pure; the dialog sends what this plans.
import { toStepAdded, type StepAddedPayload } from "@/features/projects/create-step";
import type { ReducedProject } from "@/features/projects/types";
import { ellipsizeTrimmed } from "@/lib/utils/text";

export type RequestMode = "each" | "shared";
export type Person = { userId: string; name: string };
export type RequestInput = { people: Person[]; what: string; dueDay: number | null; mode: RequestMode; folder: string };
export type RequestIssue = "people" | "what" | "notMember" | "folder";

/** The people a request may go to: the lead and the members, by user id. Nobody else, and never by name. */
export function requestable(p: Pick<ReducedProject, "leadUserId" | "memberUserIds">, people: readonly Person[]): Person[] {
  const ids = new Set([p.leadUserId, ...p.memberUserIds].filter((id): id is string => !!id));
  return people.filter((person) => ids.has(person.userId));
}

export function requestIssue(p: Pick<ReducedProject, "leadUserId" | "memberUserIds">, input: RequestInput): RequestIssue | null {
  if (input.people.length === 0) return "people";
  if (requestable(p, input.people).length !== input.people.length) return "notMember";
  if (!input.what.trim()) return "what";
  if (!input.folder.trim()) return "folder";
  return null;
}

/**
 * One project.step.added per person ("Upload <what> to <folder>", due on the chosen day), or one shared step that names the
 * people in its details. `title` builds the sentence in the viewer's language.
 */
export function requestSteps(input: RequestInput, title: (what: string, folder: string) => string, shared: (names: string) => string, ids: (prefix: "s") => string): StepAddedPayload[] {
  const text = ellipsizeTrimmed(title(ellipsizeTrimmed(input.what.trim(), 200), input.folder.trim()), 500);
  const dueDay = input.dueDay;
  if (input.mode === "shared") {
    return [toStepAdded({ title: text, dueDay, note: ellipsizeTrimmed(shared(input.people.map((person) => person.name).join(", ")), 2000) }, undefined, ids)];
  }
  return input.people.map((person) => toStepAdded({ title: text, owner: person.name, ownerUserId: person.userId, dueDay }, undefined, ids));
}

/** The link between the folder and a created step: project.linked, system sharepoint, the folder's URL. */
export const folderLink = (url: string, stepId: string) => ({ system: "sharepoint" as const, url, stepId });
