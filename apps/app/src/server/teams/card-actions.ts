// A person answers or hands over a case from its card in Teams. The submit data is the card's
// (parseSubmit); the person is the active user behind the Entra object id. Everything goes through the
// same checks as the app: mayWrite against the reduced log, then appendEventRow with source 'teams'.
import { meFor } from "@/features/auth/identity";
import type { EventLog, EventPayload } from "@/features/cases/events";
import { closedTo, mayWrite } from "@/features/cases/permissions";
import { underHandle } from "@/features/cases/stamp";
import { answersByName } from "@/features/cases/veil/facts";
import { DEFAULT_POST_AS, eventLabel } from "@/features/ideas/posting";
import { reduce, type State } from "@/features/cases/reducer";
import { seedFor } from "@/server/company-seed";
import type { Seed } from "@/features/company/types";
import { confirmCard, decidedAt, parseSubmit, textCard, type Card, type Submit } from "@/features/teams/cards";
import { createT, INTL_LOCALE, type Locale } from "@/i18n";
import { recheckLocked } from "@/lib/db/case-lock";
import { loadMembers } from "@/lib/db/knowledge";
import { namesPeople } from "@/server/veil";
import { appendEventRow, hasIdemKey, loadLogAround } from "@/lib/db/events";
import { companyBaseUrl } from "@/server/case-notice";
import { kickJira } from "@/server/jira-sync";
import type { BotActivity, BotCompany, BotPerson } from "./bot";
import { answerFromCard, type CardAnswer } from "./card-answer";

const refusal = (text: string, locale: Locale): Card => textCard({ subject: "NextUp", text }, locale);
const caseLink = (company: BotCompany, submit: Submit) => `${companyBaseUrl(company.slug)}/cases/${encodeURIComponent(submit.caseId)}`;
const timeNow = (locale: Locale) => new Intl.DateTimeFormat(INTL_LOCALE[locale], { hour: "2-digit", minute: "2-digit" }).format(new Date());

/** The company's roles and its people without a seat: who may open a case through a department or as the raiser's manager. */
const accessOf = async (companyId: string, seed: Seed) => ({ roles: seed.roles ?? [], members: await loadMembers(companyId) });

/** A submit that was read: who sent it from where, and the state it is checked against. */
type Submitted = {
  company: BotCompany; person: BotPerson; who: Parameters<typeof mayWrite>[0]; seed: Seed; log: EventLog; state: State; submit: Submit;
  access: Awaited<ReturnType<typeof accessOf>>;
  idemKey: string | null; locale: Locale;
};

/**
 * The label the app would store it under (features/ideas/posting.ts): a raiser keeps the one of their raise, and whoever was written to by
 * name answers by name.
 */
function labelOf(who: Submitted["who"], state: State, caseId: string, byName = false): string {
  if (byName) return who.name;
  const poster = { role: who.role, name: who.name, handle: who.handle, userId: who.userId ?? null };
  return eventLabel(poster, { type: "case.answered", payload: {} }, state.cases.find((c) => c.id === caseId), DEFAULT_POST_AS);
}

/** A reply from a message's card: the same case.commented the idea's conversation writes, into the same conversation. */
async function messageReply(
  { company, person, who, seed, log, state, access, submit, idemKey, locale }: Submitted, title: string,
): Promise<Card | null> {
  const t = createT(locale);
  const sent: EventPayload = { text: submit.text ?? "", ...(submit.stepId ? { stepId: submit.stepId } : { withUserId: submit.withUserId }) };
  const payload = await namesPeople(company.id, person.id, submit.caseId, sent, log.events, seed);
  if (payload === null) return refusal(t("teams.refused", { reason: t("cases.actionNoPerson") }), locale);
  // A card sent before the ids were made per idea still has the writer's own: their line says under which label they wrote.
  const other = payload.withUserId;
  const theirs = log.events.findLast((e) => e.target === submit.caseId && e.actorUserId === other && e.payload.withUserId === person.id);
  if (other !== undefined && underHandle(theirs?.actor ?? "")) payload.withHandle = true;
  const byName = other !== undefined && answersByName(log.events, seed, submit.caseId, person.id, other);
  const verdict = mayWrite(who, { type: "case.commented", target: submit.caseId, payload }, state, locale, access);
  if (!verdict.ok) return refusal(t("teams.refused", { reason: verdict.error }), locale);
  const result = await appendEventRow(
    company.id,
    { id: crypto.randomUUID(), day: 0, type: "case.commented", actor: labelOf(who, state, submit.caseId, byName), targetId: submit.caseId, payload },
    { actorUserId: person.id, source: "teams", idemKey },
  );
  if (!result.ok) return refusal(t("teams.refused", { reason: result.error }), locale);
  if (result.duplicate) return null;
  return confirmCard({ outcome: "sent", title, time: timeNow(locale), link: caseLink(company, submit), sandbox: company.stage === "sandbox" }, locale);
}

/**
 * The card to answer with, or null when this activity was already handled (Teams repeats activities;
 * the idempotency key `teams:<activity id>` makes the second one a no-op).
 */
export async function handleSubmit(company: BotCompany, person: BotPerson, activity: BotActivity, locale: Locale): Promise<Card | null> {
  const t = createT(locale);
  const refused = (reason: string) => refusal(t("teams.refused", { reason }), locale);
  const submit = parseSubmit(activity.value);
  if (!submit) return refused(t("cases.actionBadEvent"));

  const idemKey = activity.id ? `teams:${activity.id}` : null;
  if (idemKey && (await hasIdemKey(company.id, idemKey))) return null;

  const seed = await seedFor(company.slug);
  // The case's part of the log: the same state for it as the whole log, the rule the app's appendEventAction checks against
  // (lib/db/events.ts loadLogAround). A yes names a new draft project, which has no events yet.
  const log = await loadLogAround(company.id, seed, [submit.caseId]);
  const state = reduce(seed, log);
  const access = await accessOf(company.id, seed);
  const who = {
    role: person.role as "manager" | "leader" | "member",
    userId: person.id,
    me: meFor(person.id, seed.seats),
    name: person.name,
    handle: person.handle,
  };

  // The card stays in the chat after the case is decided elsewhere (the app, another card): say who answered and
  // write nothing. mayWrite refuses it too; this names the latest decision of the current cycle: a case that was
  // reopened (a no that came back, a second look) has none until it is decided again, and the card may decide it.
  const kase = state.cases.find((c) => c.id === submit.caseId);
  // A card names its case by id: one this person may not open answers like one that is not there, before anything of it is said.
  const about = { type: submit.kind === "message" ? "case.commented" : "case.asked", target: submit.caseId, payload: {} };
  if (closedTo(who, about, state, access)) return refused(t("cases.permNoCase"));
  const submitted: Submitted = { company, person, who, seed, log, state, access, submit, idemKey, locale };
  // A reply in an idea's conversation is not a decision: it goes on after the yes, like in the app.
  if (submit.kind === "message") return messageReply(submitted, kase?.title ?? "");
  const latest = kase?.decided ? kase.history.findLast((e) => e.type === "case.decided") : undefined;
  if (latest) return refusal(t("teams.refusedAnswered", { name: latest.actor, time: decidedAt(latest.ts, locale) }), locale);

  const answer = await answerFromCard({ company, person, submit, kase, state, seed });
  if (!answer.ok) {
    const reason = t(answer.error, answer.params);
    return answer.limit ? textCard({ subject: "NextUp", text: t("teams.refused", { reason }), link: caseLink(company, submit) }, locale) : refused(reason);
  }

  const written = await writeAnswer(submitted, answer);
  if (!written.ok) return refused(written.error);
  if (written.duplicate) return null;
  if (answer.type === "case.decided") kickJira(company.slug);
  return answeredCard(submitted, answer, kase?.title ?? "");
}

/** The event under the case's lock: refused when mayWrite says no to it, now or on the log as it stands once the lock is held. */
async function writeAnswer(
  { company, person, who, seed, log, state, access, submit, idemKey, locale }: Submitted, { type, payload }: CardAnswer,
): Promise<{ ok: true; duplicate: boolean } | { ok: false; error: string }> {
  const verdict = mayWrite(who, { type, target: submit.caseId, payload }, state, locale, access);
  if (!verdict.ok) return verdict;
  const id = crypto.randomUUID();
  return appendEventRow(
    company.id,
    { id, day: 0, type, actor: labelOf(who, state, submit.caseId), targetId: submit.caseId, payload },
    {
      actorUserId: person.id, source: "teams", idemKey,
      // Somebody may have answered in the app since: checked again under the case's lock, like the app's own events.
      along: (tx) => recheckLocked(tx, company.id, seed, { id, targets: [submit.caseId] }, log, (now) => {
        const again = mayWrite(who, { type, target: submit.caseId, payload }, reduce(seed, now), locale, access);
        return again.ok ? null : again.error;
      }),
    },
  );
}

/** The confirmation: what was answered and when. A yes that opened a draft says so and leads to it. */
function answeredCard({ company, submit, locale }: Submitted, { outcome, payload, draftId }: CardAnswer, title: string): Card {
  const time = timeNow(locale);
  if (draftId) {
    const link = `${companyBaseUrl(company.slug)}/projects/${encodeURIComponent(draftId)}`;
    return textCard({ subject: "NextUp", title, text: createT(locale)("teams.draftOpened", { time }), link }, locale);
  }
  const role = outcome === "handed" ? payload.to : undefined;
  return confirmCard({ outcome, title, role, time, link: caseLink(company, submit), sandbox: company.stage === "sandbox" }, locale);
}
