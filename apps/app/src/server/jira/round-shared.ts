// What every part of a sync round shares (server/jira/round.ts): the round's own counters and warnings, the checked append, and
// how a failure is judged. Not a "use server" module.
import type { EventPayload } from "@/features/cases/events";
import { maySystemAppend, parseInbound } from "@/features/integrations";
import { JiraError, type JiraAccount, type JiraApi, type JiraSettings } from "@/features/integrations/jira/types";
import type { ReducedProject } from "@/features/projects/types";
import type { RoundInput, RoundStore } from "./round";

/** One round under way: what it was given, and what it has done so far. */
export type Round = {
  api: JiraApi; store: RoundStore; input: RoundInput; settings: JiraSettings; account: JiraAccount;
  /** Things that did not work but do not stop the round. */
  warnings: string[];
  /** Events appended and issues created/changed in Jira. */
  wrote: number;
  /** The lowest sequence number a push could not finish: the cursor stays before it. Infinity = nothing held. */
  holdAt: number;
};

/** A failure of one job that retrying cannot fix by itself (no such transition, a field Jira insists on). */
export class Refused extends Error {}

/** 401 and anything that says Jira is not answering end the round; the rest is about one issue. */
export const endsRound = (e: unknown): boolean => e instanceof JiraError && (e.status === 401 || e.status === 429 || e.status === 0 || e.status >= 500);

export const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Check what the sync wants to append against the same allow-list as an outside connector, then append it. */
export async function append(r: Round, ev: { type: string; target: string; payload: EventPayload; idemKey: string }, state: { projects: ReducedProject[] }): Promise<boolean> {
  // The round is the sync: it may append what only the sync may (milestone links), and nothing a connector could not otherwise.
  const parsed = parseInbound({ type: ev.type, target: ev.target, payload: ev.payload }, ev.idemKey, { via: "sync" });
  if (!parsed.ok) throw new Refused(parsed.error);
  const verdict = maySystemAppend(parsed.event, state);
  if (!verdict.ok) throw new Refused(verdict.error);
  const res = await r.store.append(ev);
  if (!res.ok) throw new Refused(res.error);
  if (!res.duplicate) r.wrote++;
  return !res.duplicate;
}
