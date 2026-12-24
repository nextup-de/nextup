// What a card's submit writes: the event, its payload and how the confirmation names it, or why it is refused. One function per kind of answer.
// The card refuses what the server would before anything is written, so it does not depend on the server's checks. Writing it is card-actions.ts.
import { passPayload, routeOfSeat } from "@/features/cases/hand";
import { NOT_NOW_MAX_IN_ROW, PASS_LIMIT, PASS_REASON_MIN, passDueDay, REVISIT_MAX_AHEAD, revisitAllowed } from "@/features/cases/no";
import type { EventPayload } from "@/features/cases/events";
import type { ReducedCase, State } from "@/features/cases/reducer";
import { DEFAULT_CALENDAR } from "@/features/clock";
import { isWorkday, workdayOf } from "@/features/clock/calendar";
import type { Seed } from "@/features/company/types";
import { acceptPayload } from "@/features/projects/accept";
import type { Submit } from "@/features/teams/cards";
import type { MessageKey } from "@/i18n";
import { loadCalendar } from "@/lib/db/calendar";
import { flagsFor } from "@/server/flags";
import type { BotCompany, BotPerson } from "./bot";

/** `limit`: a limit is used up (the passes, the not-nows in a row); the refusal sends the person to the case in NextUp. */
type Refused = { ok: false; error: MessageKey; params?: Record<string, number>; limit?: boolean };
export type CardAnswer = {
  ok: true;
  type: "case.decided" | "case.asked" | "case.handed" | "case.answered";
  payload: EventPayload;
  outcome: "yes" | "no" | "ask" | "handed" | "replied";
  /** The project draft a yes opens. */
  draftId?: string;
};
type Asked = { company: BotCompany; person: BotPerson; submit: Submit; kase: ReducedCase | undefined; state: State; seed: Seed };

export async function answerFromCard(x: Asked): Promise<CardAnswer | Refused> {
  const { submit } = x;
  if (submit.kind === "reply") {
    // The answer to the desk's question, from the question's card: the same event the case page writes (case.answered).
    return { ok: true, type: "case.answered", payload: { text: submit.text ?? "" }, outcome: "replied" };
  }
  if (submit.kind !== "answer") {
    // A hand-over is a pass: the card stamps what the app stamps, from the state it just reduced.
    const pass = passFromCard(x.kase, x.state, x.seed, x.person.role, submit);
    return pass.ok ? { ok: true, type: "case.handed", payload: pass.payload, outcome: "handed" } : pass;
  }
  if (submit.answer === "yes") return yesFromCard(x);
  if (submit.answer === "no") return noFromCard(x);
  if (!submit.text) return { ok: false, error: "teams.errorNoQuestion" };
  return { ok: true, type: "case.asked", payload: { text: submit.text }, outcome: "ask" };
}

/** With projects on, a yes opens a draft like the app's: the person answering is the decider and sets it up. */
async function yesFromCard({ company, person, kase }: Asked): Promise<CardAnswer> {
  const yes = { ok: true, type: "case.decided", outcome: "yes" } as const;
  if (!kase || !(await flagsFor(company.slug)).projects) return { ...yes, payload: { answer: "yes" } };
  const payload = acceptPayload({ caseTitle: kase.title, decider: { userId: person.id, name: person.name } });
  return { ...yes, payload, draftId: payload.projectId as string };
}

async function noFromCard(x: Asked): Promise<CardAnswer | Refused> {
  const { submit, kase, state } = x;
  const { category, text } = submit;
  if (!category) return { ok: false, error: "teams.errorNoCategory" };
  const min = state.rules.noReasonMin;
  if (!text || text.length < min) return { ok: false, error: "teams.errorReasonShort", params: { n: min } };
  // What would make it a yes is required since the no became Reject (Kevin, 30 Nov 2026).
  const changeIf = submit.changeIf?.trim();
  if (!changeIf) return { ok: false, error: "teams.errorNoChangeIf" };
  if (category === "not-now" && kase && kase.notNowInRow >= NOT_NOW_MAX_IN_ROW) return { ok: false, error: "teams.errorNotNowLimit", limit: true };
  const revisit = await revisitFromCard(x, category);
  if (!revisit.ok) return revisit;
  return { ok: true, type: "case.decided", payload: { answer: "no", category, reason: text, changeIf, ...revisit.payload }, outcome: "no" };
}

/** The day the no comes back on: a not-now needs one, the other categories take one only where they may come back at all. */
async function revisitFromCard(
  { submit, company, state }: Asked, category: NonNullable<Submit["category"]>,
): Promise<{ ok: true; payload: { revisitDay?: number } } | Refused> {
  if (!submit.revisitDay) return category === "not-now" ? { ok: false, error: "teams.errorNoRevisit" } : { ok: true, payload: {} };
  if (!revisitAllowed(category)) return { ok: false, error: "teams.errorRevisitNotAllowed" };
  const revisitDay = await revisitDayOf(company, submit.revisitDay, state.day);
  return revisitDay === null ? { ok: false, error: "teams.errorRevisitDay", params: { max: REVISIT_MAX_AHEAD } } : { ok: true, payload: { revisitDay } };
}

/**
 * The payload of a hand-over from the card, from fresh state and never from what the card showed: a why of
 * PASS_REASON_MIN characters, the pass limit (a non-manager is stopped; the card has no Send up, so it points to NextUp), the
 * route of the seat it goes to, the answer-date floor of the new desk and, on an asked case, the flag that keeps the question.
 */
export function passFromCard(
  kase: ReducedCase | undefined,
  state: Pick<State, "day">,
  seed: Pick<Seed, "seats" | "routes">,
  role: string,
  submit: Pick<Submit, "toSeatId" | "why">,
): { ok: true; payload: EventPayload } | Refused {
  if (!submit.why || submit.why.length < PASS_REASON_MIN) return { ok: false, error: "teams.errorWhyShort", params: { n: PASS_REASON_MIN } };
  if (kase && role !== "manager" && kase.passes >= PASS_LIMIT) return { ok: false, error: "teams.errorPassLimit", params: { n: PASS_LIMIT }, limit: true };
  const toSeatId = submit.toSeatId ?? "";
  const dueDay = kase ? passDueDay(kase, state.day) : null;
  return {
    ok: true,
    payload: passPayload(seed.seats, toSeatId, submit.why, {
      routeId: routeOfSeat(seed.routes, toSeatId)?.id,
      ...(dueDay !== null ? { dueDay } : {}),
      keepsQuestion: kase?.status === "asked",
    }),
  };
}

/**
 * The working-day number of the date a no comes back on, or null when the card's date is no valid day for it: not a
 * working day of the company's calendar (a holiday is not moved to an earlier day), not after today, or more than
 * REVISIT_MAX_AHEAD working days ahead. `today` is the company's day the case state was reduced at; a demo company has no calendar
 * of its own, so its days are counted on the default one.
 */
async function revisitDayOf(company: BotCompany, isoDate: string, today: number, now: Date = new Date()): Promise<number | null> {
  const cal = company.stage === "demo" ? DEFAULT_CALENDAR : await loadCalendar(company.id);
  if (!isWorkday(isoDate, cal)) return null;
  const ahead = workdayOf(new Date(`${isoDate}T12:00:00Z`), cal) - workdayOf(now, cal);
  return ahead >= 1 && ahead <= REVISIT_MAX_AHEAD ? today + ahead : null;
}
