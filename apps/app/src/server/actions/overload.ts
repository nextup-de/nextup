"use server";
// Absence and the seat above's share of a loaded desk. Every action loads the viewer, the company's seed, the log and the
// reduced state the way appendEventAction does, resolves its target on the server (a user by id among the company's active members, a
// span by its awayId in the company's own state), checks the rights of features/overload/rights.ts against what it resolved, and
// appends with appendEventRow. The six overload events do not come through appendEventAction (server/actions/append/overload.ts), so
// these actions, the clock and the directory are their only writers.
import { revalidatePath } from "next/cache";
import { meFor, type Actor } from "@/features/auth/identity";
import { getViewerFor, type Viewer } from "@/features/auth/session";
import type { EventPayload } from "@/features/cases/events";
import { handPayload } from "@/features/cases/hand";
import { mayAppend } from "@/features/cases/permissions";
import { reduce, type ReducedCase, type State } from "@/features/cases/reducer";
import type { SeatAbove } from "@/features/clock/due";
import { seedFor } from "@/server/company-seed";
import type { Seed } from "@/features/company/types";
import { DEFAULT_POST_AS, eventLabel } from "@/features/ideas/posting";
import { seatAbove } from "@/features/knowledge";
import { seatPresent } from "@/features/overload/away";
import { awayTargets, checkSpan, currentOrNextSpan, maySetAway, mayShareLoad, mayTakeBack, type Verdict } from "@/features/overload/rights";
import { overloadOf } from "@/features/overload/reduce";
import { createT, type Locale, type MessageKey, type T } from "@/i18n";
import { getLocale } from "@/i18n/server";
import { getDb, hasDatabase } from "@/lib/db/client";
import { byId, readAll } from "@/lib/db/paged";
import { appendEventRow, loadLog, loadLogAround } from "@/lib/db/events";
import { loadKnowledge } from "@/lib/db/knowledge";
import { prepareCaseAppend } from "./append/case";
import { z } from "zod";
import { badInputSentence, parseInput } from "./input";
import { type ActionResult, fail, ok } from "@/lib/action-result";

type Ctx = { viewer: Viewer; seed: Seed; state: State; log: Awaited<ReturnType<typeof loadLog>>; above: SeatAbove; t: T; locale: Locale };
type Begun = { ok: true; ctx: Ctx } | { ok: false; error: string };

/**
 * The viewer, the seed, the log and the reduced state, as appendEventAction loads them. `around`: the cases the action is about;
 * none = only the events without a target (the absence), "company" = the whole log (the load of the desks).
 */
async function begin(input: { slug: string }, around: readonly string[] | "company"): Promise<Begun> {
  const slug = typeof input?.slug === "string" ? input.slug : "";
  const locale = await getLocale();
  const t = createT(locale);
  if (!hasDatabase()) return { ok: false, error: t("cases.actionNoDatabase") };
  const viewer = await getViewerFor(slug);
  if (!viewer) return { ok: false, error: t("cases.actionSessionExpired") };
  const seed = await seedFor(slug);
  const log = around === "company" ? await loadLog(viewer.companyId) : await loadLogAround(viewer.companyId, seed, around);
  const knowledge = await loadKnowledge(viewer.companyId);
  const above: SeatAbove = (roleId, skip) => seatAbove(knowledge, roleId, skip)?.id ?? null;
  return { ok: true, ctx: { viewer, seed, state: reduce(seed, log), log, above, t, locale } };
}

const refresh = (slug: string): void => {
  revalidatePath("/" + slug, "layout");
  revalidatePath("/", "layout"); // subdomain mode: the company is the host, so the path has no slug
};

const sentence = (t: T, v: Verdict): string => (v.ok ? "" : t(v.key));
export type AwayOutcome = ActionResult<null, string>;

/** A person of this company by id, as the server resolves them: never an id from the client alone. */
async function memberOf(companyId: string, userId: unknown): Promise<{ userId: string; active: boolean } | null> {
  if (typeof userId !== "string" || userId === "" || userId.length > 64) return null;
  const row = await getDb().user.findFirst({ where: { id: userId, companyId }, select: { id: true, active: true } });
  return row ? { userId: row.id, active: row.active } : null;
}

type Entry = Omit<Parameters<typeof appendEventRow>[1], "day" | "targetId"> & { targetId?: string };
/** Appends one event of today's: in the viewer's name, or in nobody's (`by` null) when the app writes it. */
const append = (viewer: Viewer, entry: Entry, by: string | null = viewer.userId) =>
  appendEventRow(viewer.companyId, { targetId: null, ...entry, day: 0 }, { actorUserId: by });

const MAX_CASES = 200;
/** The case ids of a bulk action: only plausible ids, and at most MAX_CASES of them. */
function caseIdsOf(input: { caseIds: string[] }): string[] {
  const plausible = (id: unknown): id is string => typeof id === "string" && id !== "" && id.length <= 64;
  return Array.isArray(input?.caseIds) ? input.caseIds.filter(plausible).slice(0, MAX_CASES) : [];
}

const SET_AWAY_KEYS = ["slug", "userId", "from", "to"];

// Shape only: the person, the days, the span, the desk and the seat are resolved and judged by each action below.
const SetAwayInput = z.tuple([z.object({ slug: z.string(), userId: z.string(), from: z.number(), to: z.number() })]);
const EndAwayInput = z.tuple([z.object({ slug: z.string(), awayId: z.string() })]);
const TakeBackInput = z.tuple([z.object({ slug: z.string(), caseIds: z.array(z.string()) })]);
const ListInput = z.tuple([z.object({ slug: z.string() })]);
const PassInput = z.tuple([
  z.object({ slug: z.string(), roleId: z.string(), caseIds: z.array(z.string()), toSeatId: z.string(), why: z.string() }),
]);
const CoverInput = z.tuple([z.object({ slug: z.string(), roleId: z.string(), seatId: z.string() })]);

/**
 * Sets an absence of a person: themselves, a company admin, or the holder of the seat directly above them. No reason is asked and
 * none is kept.
 */
export async function setAway(input: { slug: string; userId: string; from: number; to: number }): Promise<AwayOutcome> {
  if (!parseInput(SetAwayInput, [input])) return fail(await badInputSentence());
  const begun = await begin(input, []);
  if (!begun.ok) return begun;
  const { viewer, state, above, t } = begun.ctx;
  // A payload key beyond these is refused: the event carries a person and two days, nothing else.
  const onlyKnownKeys = typeof input === "object" && input !== null && Object.keys(input).every((k) => SET_AWAY_KEYS.includes(k));
  if (!onlyKnownKeys) return fail(t("cases.actionBadEvent"));
  const target = await memberOf(viewer.companyId, input.userId);
  const rights = maySetAway(viewer, target, state, above);
  if (!rights.ok) return fail(sentence(t, rights));
  const days = checkSpan(input.from, input.to, state.day);
  if (!days.ok) return fail(sentence(t, days));
  const id = `e_away_${crypto.randomUUID()}`;
  // `to` is a day number here and a hand-over's label (a string) in the core payload: the cast is the one place the two meet.
  const span = { userId: target!.userId, from: input.from, to: input.to, awayId: id, setBy: viewer.userId };
  const written = await append(viewer, { id, type: "person.away", actor: viewer.name, payload: span as unknown as EventPayload });
  if (!written.ok) return fail(written.error);
  refresh(input.slug);
  return ok();
}

/**
 * Ends an absence today. The span is found by its awayId in this company's state and the person is the span's own; the same rights as
 * setting it.
 */
export async function endAway(input: { slug: string; awayId: string }): Promise<AwayOutcome> {
  if (!parseInput(EndAwayInput, [input])) return fail(await badInputSentence());
  const begun = await begin(input, []);
  if (!begun.ok) return begun;
  const { viewer, state, above, t } = begun.ctx;
  const span = typeof input.awayId === "string" ? overloadOf(state).away.find((s) => s.awayId === input.awayId) : undefined;
  if (!span || span.endedDay !== null || span.to < state.day) return fail(t("overload.err.notAway"));
  const rights = maySetAway(viewer, await memberOf(viewer.companyId, span.userId), state, above);
  if (!rights.ok) return fail(sentence(t, rights));
  const payload = { userId: span.userId, awayId: span.awayId };
  const written = await append(viewer, { id: `e_back_${crypto.randomUUID()}`, type: "person.back", actor: viewer.name, payload });
  if (!written.ok) return fail(written.error);
  refresh(input.slug);
  return ok();
}

type Refused = { caseId: string; key: MessageKey; error?: string };
export type ShareOutcome = { done: string[]; refused: Refused[]; error?: string };
/** The action stopped before any case: nothing done, one sentence why. */
const stopped = (error: string, refused: Refused[] = []): ShareOutcome => ({ done: [], refused, error });

/**
 * Takes back the cases the clock handed away from the viewer's seat while they were away and nobody has touched since. One case.handed
 * per case to the seat it was handed away from, why 'takeback', written as system:cover with the person in `takenBy`, so it is no pass
 * of anybody (the reasoned no counts people's only).
 */
export async function takeBack(input: { slug: string; caseIds: string[] }): Promise<ShareOutcome> {
  if (!parseInput(TakeBackInput, [input])) return stopped(await badInputSentence());
  const ids = caseIdsOf(input);
  const begun = await begin(input, ids);
  if (!begun.ok) return stopped(begun.error);
  const { viewer, state, log } = begun.ctx;
  const out: ShareOutcome = { done: [], refused: [] };
  for (const caseId of ids) {
    const kase = state.cases.find((c) => c.id === caseId);
    const verdict = mayTakeBack(viewer, caseId, state, state.day, log.events);
    const last = kase?.handed[kase.handed.length - 1];
    const seat = last?.fromSeatId == null ? undefined : state.seats.find((s) => s.id === last.fromSeatId);
    const handedId = kase?.history.findLast((e) => e.type === "case.handed" && e.payload.why === "away")?.id;
    if (!kase || !verdict.ok || !seat || !handedId) {
      out.refused.push({ caseId, key: verdict.ok ? "overload.err.nothing" : verdict.key });
      continue;
    }
    // One take-back per hand-over: a second click finds the row there already.
    const payload = { ...handPayload(state.seats, seat.id, "takeback"), takenBy: viewer.userId } as EventPayload;
    const entry = { id: `e_takeback_${handedId}`, type: "case.handed" as const, actor: "system:cover", targetId: caseId, payload };
    const written = await append(viewer, entry, null);
    if (written.ok) out.done.push(caseId);
    else out.refused.push({ caseId, key: "overload.inbox.refused", error: written.error });
  }
  if (out.done.length > 0) refresh(input.slug);
  return out;
}

export type AwayTarget = { userId: string; name: string; span: { awayId: string; from: number; to: number } | null };

/**
 * The people the viewer may set away, each with the current or next span and nothing else about them: a company admin sees every active
 * member, a seat holder the people directly below.
 */
export async function listAwayTargets(input: { slug: string }): Promise<AwayTarget[]> {
  if (!parseInput(ListInput, [input])) return [];
  const begun = await begin(input, []);
  if (!begun.ok) return [];
  const { viewer, state, above } = begun.ctx;
  const activeMembers = {
    where: { companyId: viewer.companyId, active: true }, orderBy: { id: "asc" as const }, select: { id: true, name: true, active: true },
  };
  const rows = await readAll((page) => getDb().user.findMany({ ...activeMembers, ...page }), byId);
  return awayTargets(viewer, rows.map((r) => ({ userId: r.id, name: r.name, active: r.active })), state, above)
    .map((m) => ({ userId: m.userId, name: m.name, span: currentOrNextSpan(state, m.userId, state.day) }));
}

/** May the viewer share this desk's load: the seat above it, or a company admin. */
const mayShare = ({ viewer, state, above }: Ctx, roleId: unknown): Verdict =>
  typeof roleId === "string" ? mayShareLoad(viewer, roleId, state, state.day, above) : { ok: false, key: "overload.err.notAbove" };

/**
 * One case off the desk, in the viewer's name: null when it is written, else why not. The existing mayAppend judges it with the viewer
 * as the manager for this one hand-over, then the case area's append hook runs, as in appendEventAction.
 */
async function passCase({ viewer, seed, state, locale }: Ctx, kase: ReducedCase, wanted: EventPayload): Promise<string | null> {
  const who: Actor = { role: "manager", userId: viewer.userId, me: meFor(viewer.userId, seed.seats), name: viewer.name, handle: viewer.handle };
  const event = { type: "case.handed" as const, target: kase.id };
  const verdict = mayAppend(who, { ...event, payload: wanted }, state, locale);
  if (!verdict.ok) return verdict.error;
  const by = { userId: viewer.userId, role: viewer.role };
  const hook = await prepareCaseAppend({ companyId: viewer.companyId, viewer: by, ...event, payload: wanted, state, seed, locale });
  if (!hook.ok) return hook.error;
  const { payload } = hook;
  const actor = eventLabel(viewer, { type: event.type, payload }, kase, seed.postAs ?? DEFAULT_POST_AS);
  const written = await append(viewer, { id: `e_pass_${crypto.randomUUID()}`, type: event.type, actor, targetId: kase.id, payload });
  return written.ok ? null : written.error;
}

/**
 * The seat above an overloaded desk (or a company admin) passes some of its cases on: one case.handed per case under the viewer's name,
 * only for cases that are on this desk and open or in a discussion; each runs through the existing mayAppend with the viewer treated as
 * the manager for that one hand-over (so the seat, status, clock-reason and the reasoned no's pass rules apply unchanged) and through the
 * case area's append hook, as appendEventAction runs them. It counts as a pass like any person's.
 */
export async function passForDesk(input: { slug: string; roleId: string; caseIds: string[]; toSeatId: string; why: string }): Promise<ShareOutcome> {
  if (!parseInput(PassInput, [input])) return stopped(await badInputSentence());
  const ids = caseIdsOf(input);
  const begun = await begin(input, "company");
  if (!begun.ok) return stopped(begun.error);
  const { ctx } = begun;
  const rights = mayShare(ctx, input.roleId);
  if (!rights.ok) return stopped(ctx.t(rights.key), ids.map((caseId) => ({ caseId, key: rights.key })));
  const toSeatId = typeof input.toSeatId === "string" ? input.toSeatId : "";
  const why = typeof input.why === "string" ? input.why : "";
  const out: ShareOutcome = { done: [], refused: [] };
  for (const caseId of ids) {
    const kase = ctx.state.cases.find((c) => c.id === caseId);
    const undecided = kase?.status === "open" || kase?.status === "discussion";
    if (!kase || !undecided || kase.assigneeRoleId !== input.roleId) {
      out.refused.push({ caseId, key: "overload.err.notOnDesk" });
      continue;
    }
    const error = await passCase(ctx, kase, handPayload(ctx.seed.seats, toSeatId, why));
    if (error === null) out.done.push(caseId);
    else out.refused.push({ caseId, key: "overload.inbox.refused", error });
  }
  if (out.done.length > 0) refresh(input.slug);
  return out;
}

/**
 * The seat above an overloaded desk (or a company admin) appoints a cover seat for it: a seat of another role whose person is active and
 * present. The result names the seat in `done`; a refusal names it in `refused` (the field is called caseId for both actions). Adding a
 * holder stays in Settings, Org.
 */
export async function appointCover(input: { slug: string; roleId: string; seatId: string }): Promise<ShareOutcome> {
  if (!parseInput(CoverInput, [input])) return stopped(await badInputSentence());
  const begun = await begin(input, "company");
  if (!begun.ok) return stopped(begun.error);
  const { viewer, seed, state, t } = begun.ctx;
  const seatId = typeof input.seatId === "string" ? input.seatId : "";
  const rights = mayShare(begun.ctx, input.roleId);
  if (!rights.ok) return stopped(t(rights.key), [{ caseId: seatId, key: rights.key }]);
  const seat = seed.seats.find((s) => s.id === seatId);
  const person = seat?.userId == null ? null : await memberOf(viewer.companyId, seat.userId);
  const canCover = seat !== undefined && seat.roleId !== input.roleId && person?.active === true && seatPresent(state, seat.id, state.day);
  if (!canCover) return stopped(t("overload.err.nothing"), [{ caseId: seatId, key: "overload.err.nothing" }]);
  const payload = { roleId: input.roleId, seatId };
  const written = await append(viewer, {
    id: `e_cover_${crypto.randomUUID()}`, type: "desk.covered", actor: viewer.name, targetId: input.roleId, payload,
  });
  if (!written.ok) return { done: [], refused: [{ caseId: seatId, key: "overload.inbox.refused", error: written.error }] };
  refresh(input.slug);
  return { done: [seatId], refused: [] };
}
