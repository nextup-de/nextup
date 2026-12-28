// The `teams` channel: a notice as a card in the recipient's chat with the bot. It finds the person's
// conversation, builds the card for the template in the message's locale and sends it. For template
// `raised` it then notes the notice on the case, as the mail channel does, with source 'teams'.
import { PUBLIC_CONTRACT_VERSION, type NotifyChannel, type NotifyMessage, type NotifyResult } from "@nextup/contracts/public";
import { meFor } from "@/features/auth/identity";
import { mayAppend, type Actor } from "@/features/cases/permissions";
import { noticeKey, noticeText } from "@/features/cases/notice";
import { underHandle } from "@/features/cases/stamp";
import { cardIdFor } from "@/server/veil";
import { NOTICE_ACTOR } from "@/lib/utils/notice-actor";
import { reduce, type ReducedCase, type State } from "@/features/cases/reducer";
import type { CaseEvent, EventPayload } from "@/features/cases/events";
import { attachment, loopCard, loopCardKind, loopRights, NO_LOOP_RIGHTS, raisedCard, reminderCard, textCard, type Card, type CardInput, type LoopCardKind } from "@/features/teams/cards";
import { teamsApp } from "@/features/teams/config";
import { companySeed } from "@/lib/db/companies";
import { getDb } from "@/lib/db/client";
import { appendEventRow, loadLogAround } from "@/lib/db/events";
import { conversationOf } from "@/lib/db/teams";
import { companyUrl } from "@/features/tenant/urls";
import { retryableStatus, sendActivity } from "./connector";
import { textOrNull } from "@/lib/utils/guards";
import { errorText } from "@/lib/utils/errors";

const fail = (error: string, retryable: boolean): NotifyResult => ({ ok: false, error: error.slice(0, 500), retryable });

/** The state from the case's part of the log: its kind and the seats it can be handed to. */
async function stateOf(companyId: string, caseId: string): Promise<State | null> {
  const company = await getDb().company.findUnique({ where: { id: companyId }, select: { id: true, seedJson: true, stage: true } });
  if (!company) return null;
  const seed = await companySeed(company);
  return reduce(seed, await loadLogAround(companyId, seed, [caseId]));
}

/** What a loop card is built from: the event the notice is about, and who reads it. */
type LoopOn = { message: NotifyMessage; company: { id: string; slug: string }; state: State; ev: CaseEvent; who: Required<Actor> };

/** Reads it; null when the company, the person or the event cannot be found. */
async function loopOn(message: NotifyMessage, subjectId: string): Promise<LoopOn | null> {
  const eventId = textOrNull(message.data.eventId);
  const userId = message.recipient.userId;
  if (!eventId || !userId) return null;
  const db = getDb();
  const company = await db.company.findUnique({ where: { id: message.companyId }, select: { id: true, slug: true, seedJson: true, stage: true } });
  const person = await db.user.findFirst({ where: { id: userId, companyId: message.companyId }, select: { role: true, name: true, handle: true } });
  const about = await db.caseEvent.findFirst({ where: { id: eventId, companyId: message.companyId }, select: { targetId: true } });
  if (!company || !person || !about) return null;
  const seed = await companySeed(company);
  const log = await loadLogAround(message.companyId, seed, [subjectId, about.targetId]);
  const state = reduce(seed, log);
  const ev = log.events.find((e) => e.id === eventId);
  if (!ev) return null;
  const who = { role: person.role as "manager" | "leader" | "member", userId, me: meFor(userId, state.seats), name: person.name, handle: person.handle };
  return { message, company, state, ev, who };
}

/** Help asked for on a step of a project. */
function stepLoopCard({ message, company, state, ev }: LoopOn, projectId: string): Card | null {
  const project = state.projects.find((p) => p.id === projectId);
  const ask = project?.helpAsks.find((a) => a.id === ev.id) ?? project?.helpAsks.findLast((a) => a.stepId === ev.payload.stepId);
  if (!project || !ask) return null;
  const step = project.steps.find((s) => s.id === ask.stepId)?.text;
  return loopCard({ loop: "step", title: project.title, reasonText: ask.text, step, link: `${companyUrl(company.slug)}/projects/${encodeURIComponent(project.id)}` }, NO_LOOP_RIGHTS, message.locale);
}

const caseLink = (company: LoopOn["company"], kase: ReducedCase) => `${companyUrl(company.slug)}/cases/${encodeURIComponent(kase.id)}`;

/** A message on a case. The reply goes into the same conversation: the step's own, or the one with the person who wrote. */
function messageLoopCard({ message, company, state, ev, who }: LoopOn, kase: ReducedCase): Card {
  const pl: EventPayload = ev.payload;
  const writer = ev.actorUserId ?? null;
  const answersTo = typeof pl.stepId === "string" ? { stepId: pl.stepId } : writer !== null ? { withUserId: writer } : undefined;
  const canReply = answersTo !== undefined && mayAppend(who, { type: "case.commented", target: kase.id, payload: { text: "?", ...answersTo } }, state).ok;
  // The card's data is on the receiver's device: a writer under a handle is named by the id made for this idea (server/veil.ts).
  const hidden = answersTo?.withUserId !== undefined && underHandle(ev.actor);
  const replyTo = hidden ? { withUserId: cardIdFor(company.id, kase.id, answersTo.withUserId) } : answersTo;
  return loopCard(
    { loop: "message", title: kase.title, from: ev.actor, reasonText: pl.text ?? undefined, replyTo, caseId: kase.id, cardId: message.id ?? "", link: caseLink(company, kase) },
    { ...NO_LOOP_RIGHTS, message: canReply },
    message.locale,
  );
}

/** A case passed on, asked back or decided. */
function caseLoopCard({ message, company, state, ev, who }: LoopOn, kind: Exclude<LoopCardKind, "step" | "message">, kase: ReducedCase): Card {
  const pl: EventPayload = ev.payload;
  const reason = kind === "passed" ? pl.why : kind === "asked" ? pl.text : pl.answer === "no" ? pl.reason : pl.note;
  return loopCard(
    {
      loop: kind, decision: pl.answer === "no" ? "no" : "yes", title: kase.title, reasonText: reason ?? undefined, link: caseLink(company, kase),
      caseId: kase.id, cardId: message.id, kind: kase.kind, noReasonMin: state.rules.noReasonMin,
      seats: state.seats.filter((s) => !who.me.roleIds.includes(s.roleId)).map((s) => ({ id: s.id, label: s.label })),
    },
    kind === "decided" ? NO_LOOP_RIGHTS : loopRights(who, kase.id, state),
    message.locale,
  );
}

/**
 * A loop notice as a card: the case's or project's title, the reason from the event the notice is about, a link to it, and the buttons this receiver may
 * use, asked of mayAppend against the state as it is now. Null when the notice's case, project or event cannot be found: the caller sends the text card.
 */
async function loopCardFor(message: NotifyMessage, kind: LoopCardKind): Promise<Card | null> {
  const subjectId = textOrNull(message.data.subjectId) ?? textOrNull(message.data.caseId);
  const on = subjectId ? await loopOn(message, subjectId) : null;
  if (!subjectId || !on) return null;
  if (kind === "step") return stepLoopCard(on, subjectId);
  const kase = on.state.cases.find((c) => c.id === subjectId);
  if (!kase) return null;
  return kind === "message" ? messageLoopCard(on, kase) : caseLoopCard(on, kind, kase);
}

async function cardFor(message: NotifyMessage): Promise<Card> {
  const base: CardInput = { title: undefined, link: message.link ?? undefined, subject: message.subject, text: message.text };
  const loop = loopCardKind(message.template);
  if (loop) return (await loopCardFor(message, loop)) ?? textCard(base, message.locale);
  const caseId = textOrNull(message.data.caseId) ?? textOrNull(message.data.subjectId);
  const isRaised = message.template === "raised";
  const isDeadline = message.template === "reminder.deadline";
  if (!(isRaised || isDeadline) || !caseId) return textCard(base, message.locale);

  const state = await stateOf(message.companyId, caseId);
  const kase = state?.cases.find((c) => c.id === caseId);
  if (!state || !kase) return textCard(base, message.locale);

  const mine = meFor(message.recipient.userId || null, state.seats);
  const input: CardInput = {
    ...base,
    caseId,
    cardId: message.id,
    title: kase.title,
    body: kase.body,
    kind: kase.kind,
    fromUnit: kase.fromDept || kase.from,
    routeLabel: kase.route?.type,
    seats: state.seats.filter((s) => !mine.roleIds.includes(s.roleId)).map((s) => ({ id: s.id, label: s.label })),
    noReasonMin: state.rules.noReasonMin,
  };
  if (isRaised) return raisedCard(input, message.locale);
  const escalated = kase.escalated;
  const toYou = !!escalated?.toSeatId && mine.seatIds.includes(escalated.toSeatId);
  return reminderCard(
    { ...input, variant: toYou ? "escalation" : "desk", role: toYou ? escalated?.from : escalated?.to, daysLate: Math.max(0, state.day - kase.dueDay) },
    message.locale,
  );
}

export const teamsChannel: NotifyChannel = {
  info: { kind: "NotifyChannel", id: "teams", contractVersion: PUBLIC_CONTRACT_VERSION },

  async send(message: NotifyMessage): Promise<NotifyResult> {
    const app = teamsApp();
    if (!app) return fail("Teams is not set up", false);
    const userId = message.recipient.userId;
    const conversation = userId ? await conversationOf(message.companyId, userId) : null;
    if (!conversation) return fail("no Teams chat", false);

    let sent: { status: number; id: string | null };
    try {
      const card = await cardFor(message);
      sent = await sendActivity(app, conversation.serviceUrl, conversation.conversationId, { type: "message", attachments: [attachment(card)] });
    } catch (e) {
      return fail(errorText(e), true);
    }
    if (sent.status < 200 || sent.status >= 300) return fail(`Teams answered ${sent.status}`, retryableStatus(sent.status));

    if (message.template === "raised") {
      const eventId = textOrNull(message.data.eventId);
      const caseId = textOrNull(message.data.caseId);
      if (eventId && caseId) {
        const key = noticeKey(eventId);
        const noted = await appendEventRow(
          message.companyId,
          { id: "e_" + key.replace(":", "_"), day: 0, type: "case.commented", actor: NOTICE_ACTOR, targetId: caseId, payload: { text: noticeText(message.locale), channel: "teams" } },
          { source: "teams", idemKey: key },
        );
        // The card is out; a failed note must not send it again.
        if (!noted.ok) console.warn("[notify] teams", message.id, "sent, but the note on the case was not saved:", noted.error);
      }
    }
    return { ok: true, providerMessageId: sent.id };
  },
};
