// The box under the stage line of the raiser's own idea (Paper "KEEP · Progress · sent back to you", "· not taken on", "· now a project"):
// what came back from the desk, and from whom and when. Null while the idea simply waits on its desk: then the card shows the desk and the
// promise instead. Pure: the reduced case in, the facts out; the sentences are built at render.
import type { ReducedCase } from "./reducer";

export type RaiserBox =
  | { kind: "back"; by: string; day: number; text: string }
  | { kind: "no"; by: string; day: number; reason: string; changeIf: string }
  | { kind: "project"; by: string; day: number; projectId: string };

/** The window event "Edit the idea" in the raiser's box sends (detail: the idea's id): the idea's card opens its own editing. */
export const EDIT_IDEA_EVENT = "nh:edit-idea";

export function raiserBox(c: Pick<ReducedCase, "status" | "question" | "decided" | "withdrawn" | "appeal">): RaiserBox | null {
  if (c.withdrawn !== null) return null;
  if (c.status === "asked" && c.question) return { kind: "back", by: c.question.by, day: c.question.day, text: c.question.text };
  const d = c.decided;
  // A second look still open is the appeal's own business (components/cases/SecondLook), not a no to act on.
  if (d?.answer === "no" && !(c.appeal !== null && c.appeal.decided === null)) return { kind: "no", by: d.by, day: d.day, reason: d.reason, changeIf: d.changeIf };
  if (d?.answer === "yes" && d.projectId) return { kind: "project", by: d.by, day: d.day, projectId: d.projectId };
  return null;
}
