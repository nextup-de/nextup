// One sync round for one company: push what people did in NextUp to Jira, then pull what changed in
// Jira back, in that order (so when both sides changed the same step in one round, NextUp wins).
// The pure decisions are in features/integrations/jira (plan, pull, status); this file and its parts (round-push.ts,
// round-versions.ts, round-pull.ts, round-shared.ts) do the calling, and know nothing about the database or the
// vault: they get a RoundStore. That is what lets tests/unit/server/jira/round.test.ts run whole rounds against the fake
// Jira with an in-memory log.
// Not a "use server" module.
import type { EventPayload } from "@/features/cases/events";
import type { CalendarSpec } from "@/features/clock";
import { planPush, type SeqEvent } from "@/features/integrations/jira/plan";
import type { JiraAccount, JiraApi, JiraSettings } from "@/features/integrations/jira/types";
import type { ReducedProject } from "@/features/projects/types";
import { pull } from "./round-pull";
import { pushIssues } from "./round-push";
import type { Round } from "./round-shared";
import { pushVersions } from "./round-versions";

/** What a round needs from the company's log. server/jira-sync.ts backs it with the database. */
export type RoundStore = {
  /** The company's reduced state right now. */
  state(): Promise<{ projects: ReducedProject[] }>;
  /** The project.* events after this sequence number, oldest first. */
  eventsSince(after: number): Promise<SeqEvent[]>;
  /** Append as the sync actor. `duplicate` = the idempotency key was already used. */
  append(ev: { type: string; target: string; payload: EventPayload; idemKey: string }): Promise<{ ok: true; duplicate: boolean } | { ok: false; error: string }>;
};

export type RoundInput = {
  settings: JiraSettings;
  enabledAt: Date | null;
  /** Integration.pushedSeq and Integration.pulledAt: where the last good round got to. */
  pushedSeq: number;
  pulledAt: Date | null;
  /** The integration account, once known (Integration.account). */
  account: JiraAccount | null;
  /** Read every linked issue, not only the recent changes (hourly, and the first round). */
  reconcile: boolean;
  now: Date;
  /** The company's working-day calendar: milestone days become Jira version dates through it (plan JSY D21). */
  calendar: CalendarSpec;
};

export type RoundResult = {
  account: JiraAccount;
  pushedSeq: number;
  pulledAt: Date;
  /** Events appended and issues created/changed in Jira: zero means the round changed nothing. */
  wrote: number;
  /** Things that did not work but do not stop the round (one issue refused a move). The first goes to lastError. */
  warnings: string[];
};

export async function runRound(api: JiraApi, store: RoundStore, input: RoundInput): Promise<RoundResult> {
  const { settings } = input;
  const account = input.account ?? (await api.myself());
  const r: Round = { api, store, input, settings, account, warnings: [], wrote: 0, holdAt: Infinity };

  // ---- push ---------------------------------------------------------------------------------------
  const state0 = await store.state();
  const events = await store.eventsSince(input.pushedSeq);
  // The first round ever has nothing to replay: what people did before Jira was switched on is not for Jira.
  const first = input.pulledAt === null && input.pushedSeq === 0;
  const batchMax = events.length ? events[events.length - 1].seq : input.pushedSeq;
  const jobs = planPush(state0, first ? [] : events, settings, { enabledAt: input.enabledAt });
  await pushIssues(r, jobs, state0);
  // ---- versions (plan JSY): milestones <-> Jira versions, and a step's fix versions -----------------------
  const pushed = await pushVersions(r, state0, first ? [] : events);
  const pushedSeq = Math.max(input.pushedSeq, Number.isFinite(r.holdAt) ? r.holdAt - 1 : batchMax);

  // ---- pull ---------------------------------------------------------------------------------------
  const state1 = jobs.length || pushed.versionsWrote || pushed.marksWrote ? await store.state() : state0;
  await pull(r, state1, events, pushed);

  return { account, pushedSeq, pulledAt: input.now, wrote: r.wrote, warnings: r.warnings };
}
