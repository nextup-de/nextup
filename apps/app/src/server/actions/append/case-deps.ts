// What the case hook of the append action (case.ts) asks the database, and the one question its parts share: is this a case the person may open?
import { reduce, type ReducedCase } from "@/features/cases/reducer";
import type { Role } from "@/config/roles";
import { translate } from "@/i18n";
import { getDb } from "@/lib/db/client";
import { loadLogAround } from "@/lib/db/events";
import type { Tx } from "@/lib/db/integrations";
import { loadCaseFor, type LogViewer } from "@/lib/db/viewer-log";
import type { AppendCtx, AppendHook } from "./shared";

/** What the hook asks the database; a test hands in its own. */
export type CaseAppendDeps = {
  /** May this viewer open this case of this company? A missing id, another company's and a private case all answer false. */
  openable: (companyId: string, viewer: LogViewer, id: string) => Promise<boolean>;
  /** The cases as the log says they stand now, reduced together (a merge or a link of one is known to the other). */
  reducedCases: (c: AppendCtx, ids: readonly string[]) => Promise<ReducedCase[]>;
  /** Was another case of this company merged into this one? True when a case.merged event with `into` = this case exists. */
  mergedInto: (companyId: string, caseId: string, tx?: Tx) => Promise<boolean>;
};

export const dbDeps: CaseAppendDeps = {
  openable: async (companyId, viewer, id) => (await loadCaseFor(companyId, viewer, id)) !== null,
  reducedCases: async (c, ids) => {
    const state = reduce(c.seed, await loadLogAround(c.companyId, c.seed, ids));
    return state.cases.filter((x) => ids.includes(x.id));
  },
  mergedInto: async (companyId, caseId, tx) =>
    (await (tx ?? getDb()).caseEvent.count({ where: { companyId, type: "case.merged", payload: { path: ["into"], equals: caseId } } })) > 0,
};

export const viewerOf = (c: AppendCtx): LogViewer => ({ userId: c.viewer.userId, role: c.viewer.role as Role });

export const refuse = (c: AppendCtx, key: Parameters<typeof translate>[1]): AppendHook => ({ ok: false, error: translate(c.locale, key) });

/** A case of this company the viewer may open, other than the one the event is about; null for anything else, so none of it shows which. */
export async function knownCase(c: AppendCtx, deps: CaseAppendDeps, id: unknown): Promise<ReducedCase | null> {
  if (typeof id !== "string" || id === "" || id.length > 64 || id === c.target) return null;
  const inState = c.state.cases.find((x) => x.id === id);
  if (inState?.seed) return inState;
  if (!(await deps.openable(c.companyId, viewerOf(c), id))) return null;
  return inState ?? (await deps.reducedCases(c, [id])).find((x) => x.id === id) ?? null;
}
