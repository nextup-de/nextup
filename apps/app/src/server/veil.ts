// The server's half of features/cases/veil/: the key the ids of people under a handle are made with, what is sent to a browser with them
// in place, and what a browser that lacks the real ids is told instead. Only at the way out and the way in: the log the server reduces and
// checks rights against (lib/db/viewer-log.ts, actions/append/) always has the real ids.
import { createHmac } from "node:crypto";
import { usableAuthSecret } from "@/features/admin/environment";
import { meFor } from "@/features/auth/identity";
import type { CaseEvent, EventPayload } from "@/features/cases/events";
import { reduce } from "@/features/cases/reducer";
import { ruleApprovals } from "@/features/cases/rule-steps";
import { underHandle } from "@/features/cases/stamp";
import { idsNamed, ties, unveilPayload } from "@/features/cases/veil/back";
import type { IdFor, VeilSeed } from "@/features/cases/veil/facts";
import { veil } from "@/features/cases/veil/out";
import { veiledId } from "@/features/cases/veil/id";
import { lineKeys, unitsOf, viewerKeys } from "@/features/cases/visibility";
import type { Seed, ViewerFacts } from "@/features/company/types";
import { getDb } from "@/lib/db/client";
import { loadMembers } from "@/lib/db/knowledge";
import type { LogViewer } from "@/lib/db/viewer-log";

/** Keyed with the server's secret and named for this one use, so nobody without it can work out whose id it is or that two belong together. */
const idFor = (companyId: string): IdFor => (scope, userId) => {
  const secret = usableAuthSecret(process.env.AUTH_SECRET);
  if (!secret) throw new Error("AUTH_SECRET is not configured: without it anybody could work out whose id it is");
  return veiledId(createHmac("sha256", secret).update(["handle-id", companyId, scope, userId].join(":")).digest("hex"));
};

type Shipped<S> = { events: CaseEvent[]; seed: S; facts: ViewerFacts };

/**
 * The log and seed `viewer` may see, as their browser gets them. `full` is the company's whole seed: its seats, roles and rules, for what the
 * browser is told instead of the ids.
 */
export async function veilFor<S extends VeilSeed>(companyId: string, viewer: LogViewer, events: CaseEvent[], seed: S, full: Seed): Promise<Shipped<S>> {
  const hidden = [...new Set(events.flatMap((e) => (e.actorUserId && underHandle(e.actor) ? [e.actorUserId] : [])))].filter((id) => id !== viewer.userId);
  // bounded: the people in this log
  const names = hidden.length === 0 ? [] : await getDb().user.findMany({ where: { companyId, id: { in: hidden } }, select: { id: true, name: true } });
  const nameOf = new Map(names.map((u) => [u.id, u.name]));
  const seated = new Set(full.seats.flatMap((s) => (s.userId === null ? [] : [s.userId])));
  const out = veil(events, seed, { viewerId: viewer.userId, idFor: idFor(companyId), seated, nameOf: (id) => nameOf.get(id) ?? null });
  return { events: out.events, seed: { ...seed, ...out.seed }, facts: await factsFor(companyId, viewer, events, seed, full) };
}

/** What the browser would have worked out from the raiser's seat: whether the idea is in this viewer's line, and whom the rules ask instead of the raiser. */
async function factsFor(companyId: string, viewer: LogViewer, events: CaseEvent[], seed: VeilSeed, full: Seed): Promise<ViewerFacts> {
  const seeded = seed.cases.flatMap((c) => (c.fromUserId && underHandle(c.from) ? [{ id: c.id, raiser: c.fromUserId, choice: false }] : []));
  const raised = events.flatMap((e) => (e.type === "case.raised" && e.target && e.actorUserId && underHandle(e.actor)
    ? [{ id: e.target, raiser: e.actorUserId, choice: (e.payload.visibility ?? null) !== null }] : []));
  const veiled = [...seeded, ...raised].filter((x) => x.raiser !== viewer.userId);
  if (veiled.length === 0) return { lineCases: [], ruleApprovals: {} };
  const ctx = { seats: full.seats, roles: full.roles ?? [], members: await loadMembers(companyId) };
  const me = meFor(viewer.userId, full.seats);
  const mine = new Set(viewerKeys(me, viewer.role, unitsOf(me, ctx)));
  const lineCases = veiled.filter((x) => !x.choice && lineKeys(x.raiser, ctx).some((k) => mine.has(k))).map((x) => x.id);

  // The rules never ask the raiser to approve. Only an idea of somebody with a seat can come out differently.
  const seated = new Set(full.seats.map((s) => s.userId));
  const own = new Set(veiled.filter((x) => seated.has(x.raiser)).map((x) => x.id));
  if (own.size === 0) return { lineCases, ruleApprovals: {} };
  const state = reduce({ ...full, ...seed }, { events, day: events.at(-1)?.day ?? 0 }); // which rules apply does not hang on the day
  const asks = state.cases.filter((c) => own.has(c.id)).flatMap((c) => {
    const real = ruleApprovals(c, state);
    return JSON.stringify(real) === JSON.stringify(ruleApprovals({ ...c, fromUserId: null }, state)) ? [] : [[c.id, real] as const];
  });
  return { lineCases, ruleApprovals: Object.fromEntries(asks) };
}

/** The id a Teams card carries for the writer of a private line, so an answer goes back to the handle without saying whose it is. */
export const cardIdFor = (companyId: string, caseId: string, userId: string): string => idFor(companyId)(caseId, userId);

/**
 * The payload of an event from a browser or a card, with the ids made for its idea turned back into the people's own. Null when it names
 * somebody nobody knows (a made-up id, another company's, one from another idea, or that of a person who is not under a handle here), and
 * when it puts a real id beside a handle.
 */
export async function namesPeople(
  companyId: string, me: string, target: string | null, payload: EventPayload, events: readonly CaseEvent[], seed: VeilSeed,
): Promise<EventPayload | null> {
  if (ties(payload, me)) return null;
  const real = target === null ? payload : unveilPayload(payload, target, events, seed, idFor(companyId));
  if (real === null) return null;
  const ids = [...new Set(idsNamed(real))];
  if (ids.length === 0) return real;
  return (await getDb().user.count({ where: { companyId, id: { in: ids } } })) === ids.length ? real : null;
}
