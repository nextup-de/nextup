// A merge and a link name a second case (case.ts): the person must be able to open both, here and now. A case they cannot open, another
// company's and an unknown id are the same missing case to them (mayAppend refuses it as one); the other case comes from the log as it stands.
import { MERGE_NOTE_MAX } from "@/features/cases/links";
import type { EventPayload } from "@/features/cases/events";
import type { ReducedCase } from "@/features/cases/reducer";
import { translate } from "@/i18n";
import type { Tx } from "@/lib/db/integrations";
import { knownCase, viewerOf, type CaseAppendDeps } from "./case-deps";
import { refuse, type AppendCtx, type AppendHook } from "./shared";

/**
 * Both cases as one log says they stand: the merge or link of one is known to the other, so a second link, a case that absorbed repeats and a
 * merged case are seen whichever of the two the event names.
 */
async function refreshBoth(c: AppendCtx, deps: CaseAppendDeps, own: string, other: ReducedCase): Promise<void> {
  const both = await deps.reducedCases(c, [own, other.id]);
  for (const fresh of both.length === 2 ? both : [other]) {
    const at = c.state.cases.findIndex((x) => x.id === fresh.id);
    if (at >= 0) c.state.cases[at] = fresh;
    else c.state.cases.push(fresh);
  }
}

/** A case the log happened to carry but the person may not open is no case to them either. */
function forget(c: AppendCtx, named: string): void {
  const at = c.state.cases.findIndex((x) => x.id === named && x.id !== c.target);
  if (at >= 0) c.state.cases.splice(at, 1);
}

function cutNote(payload: EventPayload): EventPayload {
  if (typeof payload.note !== "string") return payload;
  const { note, ...rest } = payload;
  const cut = note.trim().slice(0, MERGE_NOTE_MAX);
  return cut ? { ...payload, note: cut } : rest;
}

export async function prepareSecondCase(c: AppendCtx, deps: CaseAppendDeps): Promise<AppendHook> {
  const merge = c.type === "case.merged";
  const own = c.target;
  const inSeed = c.state.cases.find((x) => x.id === own)?.seed;
  if (!inSeed && own && !(await deps.openable(c.companyId, viewerOf(c), own))) return refuse(c, "cases.permNoCase");
  // A case another case was merged into stays the destination (no chain). That merge is on the other case's log, which the two
  // cases read below do not hold, so it is looked up here, in this company.
  if (merge && own && (await deps.mergedInto(c.companyId, own))) return refuse(c, "cases.permMerge");

  const named = c.payload[merge ? "into" : "to"];
  const other = await knownCase(c, deps, named);
  if (other && own) await refreshBoth(c, deps, own, other);
  if (!other && typeof named === "string") forget(c, named);

  const payload = merge ? cutNote({ ...c.payload }) : { ...c.payload };
  if (!other || !own) return { ok: true, payload };
  // Somebody may merge or withdraw either case before this event is written, so both are locked and asked again then.
  const refusal = async (tx: Tx) => (merge && (await deps.mergedInto(c.companyId, own, tx)) ? translate(c.locale, "cases.permMerge") : null);
  return { ok: true, payload, second: { id: other.id, refusal } };
}
