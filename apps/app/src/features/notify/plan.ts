// What an event becomes: the outbox rows for one event, already gated. Pure - the state after the
// event, the people, their choices and the company's switches in; drafts out. Nothing here reads a database or
// sends; the loop that calls it writes the drafts with enqueue(), and a failure there never fails the append.
import type { Prisma } from "@prisma/client";
import { usersOfRole, type SeatRow } from "@/features/auth/identity";
import { composeNoticeMail, noticeKey, type RaisedNotice } from "@/features/cases/notice";
import type { ReducedCase, State } from "@/features/cases/reducer";
import { hasClosedAudience } from "@/features/cases/visibility";
import { byClock } from "@/features/clock/actor";
import { loopNotices } from "@/features/loop/notice";
import { createT, DEFAULT_LOCALE, type Locale } from "@/i18n";
import type { OutboxDraft } from "@/features/notify/types";
import { AGENT_LOOP_TYPES, AGENT_REMINDER_AUDIENCE } from "./areas/agent";
import { APPROVAL_LOOP_TYPES, APPROVAL_REMINDER_AUDIENCE } from "./areas/approval";
import { CASE_LOOP_TYPES, CASE_REMINDER_AUDIENCE } from "./areas/case";
import { OVERLOAD_LOOP_TYPES, OVERLOAD_REMINDER_AUDIENCE } from "./areas/overload";
import { PROJECT_LOOP_TYPES, PROJECT_REMINDER_AUDIENCE } from "./areas/project";
import type { PlanEvent, ReminderAudienceFn } from "./areas/shared";
import { ADD_MAIL_PREFIX, noticeChannelFor, type NoticeChannelRule } from "./channels";
import { chosenChannels } from "./rows";
import { FOLLOWING_TEMPLATE as FOLLOWING_COPY } from "@/features/loop/notice/case";
import { followsTemplate, NOTIFY_GROUPS, type NotifyGroup } from "./digest";
import { gateOf, prefOf, NO_PREF, type GateCompany } from "./gate";
import { toPublicEvents } from "./public-events";
import { REMINDER_KINDS, renderTemplate, type ReminderKind, type ReminderTemplate } from "./templates";

/** Who can get a mail. Name and handle only greet; who gets what is decided by id. */
export type PlanPerson = {
  id: string; email: string | null; locale: Locale; name?: string; handle?: string | null;
  /** Has a Teams conversation with the bot. Only counts when `PlanCtx.teamsOn`. */
  teams?: boolean;
  /** A manager: may confirm any typed result as the second person (features/projects/confirm.ts). */
  manager?: boolean;
};
export type PlanPref = { userId: string; template: string; on: boolean };
type PlanSubscription = { id: string; events: readonly string[]; on: boolean };

export type PlanCtx = {
  companyId: string;
  state: State;
  people: PlanPerson[];
  prefs: PlanPref[];
  company: GateCompany;
  subscriptions: PlanSubscription[];
  baseUrl: string;
  /** Teams works for the company: the app is set up, the switch is on, the tenant is known. */
  teamsOn?: boolean;
  /** The date of a working day, ISO; missing or null where the company has no calendar. */
  dateOfDay?: (day: number) => string | null;
  /** CompanyConfig.noticeChannels: the company's rule per notice group. Missing = Teams else mail. */
  noticeChannels?: unknown;
};

/** A drafted row: the outbox draft, which also may be the in-app copy, written as `sent`. */
export type PlannedDraft = Omit<OutboxDraft, "status"> & { status: OutboxDraft["status"] | "sent" };

/** The notice group a template belongs to (`raised`, `loop`, `reminders`, `digest`); null for one outside them (a webhook). */
export function groupOf(template: string): NotifyGroup | null {
  const groups = Object.keys(NOTIFY_GROUPS) as NotifyGroup[];
  return groups.find((g) => NOTIFY_GROUPS[g].includes(template)) ?? null;
}

export type { PlanEvent };

/**
 * The loop events of server/loop-notice.ts, composed from the areas in their order.
 * Composer (docs/process/README.md): a phase adds to its file under areas/, never here.
 */
export const LOOP_TYPES: ReadonlySet<string> = new Set<string>([
  ...CASE_LOOP_TYPES, ...PROJECT_LOOP_TYPES, ...AGENT_LOOP_TYPES, ...APPROVAL_LOOP_TYPES, ...OVERLOAD_LOOP_TYPES,
]);

/** Who each reminder kind goes to, composed from the areas in their order. */
const REMINDER_AUDIENCE: Record<ReminderKind, ReminderAudienceFn> = {
  ...CASE_REMINDER_AUDIENCE, ...PROJECT_REMINDER_AUDIENCE, ...AGENT_REMINDER_AUDIENCE, ...APPROVAL_REMINDER_AUDIENCE, ...OVERLOAD_REMINDER_AUDIENCE,
};

const isReminder = (k: unknown): k is ReminderKind => (REMINDER_KINDS as readonly unknown[]).includes(k);

type Rest = Omit<OutboxDraft, "channel" | "recipientUserId" | "address" | "status" | "lastError">;
type Compose = (p: PlanPerson, email: string | null, reachable: boolean) => Rest | null;

/** What every branch of planNotices writes with: the drafts so far and the ways to add to them. */
type Planner = ReturnType<typeof plannerFor>;

/** The links, people lookups and writers one event's planning shares; every row lands in `drafts`, in order. */
function plannerFor(ev: PlanEvent, ctx: PlanCtx) {
  const { state, baseUrl } = ctx;
  const drafts: PlannedDraft[] = [];
  const person = (id: string) => ctx.people.find((p) => p.id === id);
  const caseLink = (id: string) => `${baseUrl}/cases/${encodeURIComponent(id)}`;
  const projectLink = (id: string) => `${baseUrl}/projects/${encodeURIComponent(id)}`;
  const usersOfSeat = (seatId: string | null | undefined): string[] => {
    const roleId = seatId ? state.seats.find((s: SeatRow) => s.id === seatId)?.roleId : undefined;
    return roleId ? usersOfRole(state.seats, roleId) : [];
  };

  /** `undeliverable`: why a message that may leave cannot; it is written as failed, so /admin lists it. */
  const push = (d: Omit<OutboxDraft, "status" | "lastError" | "channel">, channel: string, userId: string | null, undeliverable: string | null = null) => {
    const gate = gateOf(ctx.company, channel, d.template, userId ? prefOf(ctx.prefs, userId, d.template, followsTemplate(d.template)) : NO_PREF);
    const status = !gate.send ? "skipped" : undeliverable ? "failed" : "pending";
    drafts.push({ ...d, channel, status, lastError: !gate.send ? gate.reason : undeliverable });
  };
  /**
   * One notice to one person: the rows for the channels the company's rule (and the person's +mail) chose, then
   * one in-app copy under `appKey`, which depends on the event and the person only, so a retry after the rule
   * changed writes no second copy. `mail` is the address to use; none means mail cannot deliver, which is
   * written as a failed row when `diagnose` is set and no other channel reaches the person (so /admin sees it).
   */
  const notify = (p: PlanPerson, rest: Rest, appKey: string, mail: string | null, diagnose: boolean, also?: "teams" | "mail") => {
    const channels = channelsFor(ctx, p, rest.template);
    // The writer sent the message this way too (sendVia): it goes there as well; Teams that does not reach the person becomes mail.
    const wanted = also === "teams" && !(ctx.teamsOn && p.teams) ? "mail" : also;
    if (wanted && !channels.includes(wanted)) channels.push(wanted);
    const reachable = channels.some((c) => (c === "teams" ? true : !!mail));
    channels.forEach((c, i) => {
      const key = i === 0 ? rest.key : `${rest.key}:${c}`;
      if (c === "teams") push({ ...rest, key, recipientUserId: p.id, address: null }, "teams", p.id);
      else if (mail) push({ ...rest, key, recipientUserId: p.id, address: mail }, "mail", p.id);
      else if (diagnose && !reachable) push({ ...rest, key, recipientUserId: p.id, address: null }, "mail", p.id, `no mail address for ${p.name || p.id}`);
    });
    drafts.push({ ...rest, key: appKey, channel: "inapp", recipientUserId: p.id, address: null, status: "sent", lastError: null });
  };
  // Never to the actor, never to someone who is not an active member. `reachable` tells the composer whether an
  // outside row can be written. A person with neither mail nor Teams still gets the in-app copy and, as before,
  // a failed mail row so the admin sees that a notice reached nobody outside (Settings -> Notifications).
  // Returns false when no row was written.
  const mailTo = (userId: string, template: string, appKey: string, d: Compose): boolean => {
    const p = person(userId);
    if (!p || (ev.actorUserId && ev.actorUserId === userId)) return false;
    const reachable = channelsFor(ctx, p, template).some((c) => c === "teams" || !!p.email);
    const rest = d(p, p.email, reachable);
    if (!rest) return false;
    notify(p, rest, appKey, p.email, true);
    return true;
  };

  return { drafts, person, caseLink, projectLink, usersOfSeat, push, notify, mailTo };
}

/** Which outside channels a person gets this notice on, the first one with the row's own key. */
function channelsFor(ctx: PlanCtx, p: PlanPerson, template: string): ("mail" | "teams")[] {
  const group = groupOf(template);
  const rule: NoticeChannelRule = group ? noticeChannelFor({ noticeChannels: ctx.noticeChannels }, group) : "teams-else-mail";
  const viaTeams = !!ctx.teamsOn && !!p.teams;
  if (rule === "mail") return ["mail"];
  if (rule === "both") return viaTeams ? ["mail", "teams"] : ["mail"];
  // The person's own choice for the notice's row (Paper "Notifications · interactions" 5): Teams, mail, both or only the bell.
  const chosen = chosenChannels(template, ctx.prefs.filter((r) => r.userId === p.id), viaTeams);
  if (chosen) return chosen;
  if (!viaTeams) return ["mail"];
  const addMail = group && ctx.prefs.some((r) => r.userId === p.id && r.template === `${ADD_MAIL_PREFIX}${group}` && r.on);
  return addMail ? ["teams", "mail"] : ["teams"];
}

/** A raised case: the notice to every holder of the seat it went to. */
function planRaised(ev: PlanEvent, ctx: PlanCtx, pl: Planner, kase: ReducedCase) {
  const { state, baseUrl } = ctx;
  const seatId = ev.payload.assigneeRoleHolderId ?? kase.assigneeSeatId ?? kase.route?.ownerSeatId ?? null;
  let first = true;
  for (const userId of pl.usersOfSeat(seatId)) {
    pl.mailTo(userId, "raised", `${noticeKey(ev.id)}:${userId}:app`, (p, email, reachable) => {
      // composeNoticeMail only needs someone to send to; a Teams row has no address.
      const n: RaisedNotice = {
        eventId: ev.id, slug: "", day: state.day,
        case: { id: kase.id, title: kase.title, body: kase.body, from: kase.from, routeId: kase.routeId, dueDay: kase.dueDay, dueDate: ctx.dateOfDay?.(kase.dueDay) ?? null },
        route: { id: kase.route?.id ?? null, label: kase.route?.type ?? null, ownerName: p.name || null, ownerEmail: email ?? p.id, deputyName: kase.route?.deputy ?? null },
        links: { inbox: `${baseUrl}/leader`, case: pl.caseLink(kase.id) },
      };
      const mail = composeNoticeMail(n, p.locale);
      if (!mail) return null;
      // The pairing key (what /admin's "send again" finds) goes to the first holder who can be reached.
      const key = first && reachable ? noticeKey(ev.id) : `${noticeKey(ev.id)}:${userId}`;
      if (reachable) first = false;
      return { key, template: "raised", locale: p.locale, subject: mail.subject, text: mail.text, link: n.links.case, data: { eventId: ev.id, caseId: kase.id } };
    });
  }
}

/** A loop event: the notices loopNotices composes, one mail per address. */
function planLoop(ev: PlanEvent, ctx: PlanCtx, pl: Planner) {
  const { state, baseUrl } = ctx;
  const { person } = pl;
  const people = ctx.people.map((p) => ({ id: p.id, name: p.name ?? "", email: p.email, handle: p.handle ?? null, manager: !!p.manager }));
  // One mail per address, never to the address of whoever did it (as loopMails); the in-app copy goes to every person.
  const sentTo = new Set<string>(ev.actorUserId && person(ev.actorUserId)?.email ? [person(ev.actorUserId)!.email!] : []);
  for (const n of loopNotices({ ev, state, people, baseUrl }, (np) => person(np.id)?.locale ?? DEFAULT_LOCALE)) {
    const p = person(n.userId);
    if (!p) continue;
    const mail = p.email && !sentTo.has(p.email) ? p.email : null;
    if (mail) sentTo.add(mail);
    // A follower's copy is not the message's own: only the person it is for gets it the way the writer picked.
    const also = n.template === FOLLOWING_COPY ? undefined : ev.payload.sendVia;
    pl.notify(p, { key: `loop:${ev.id}:${p.id}`, template: n.template ?? `loop.${ev.type}`, locale: p.locale, subject: n.subject, text: n.text, link: n.link, data: { eventId: ev.id, subjectId: ev.target } },
      `loop:${ev.id}:${p.id}:app`, mail, false, also === "teams" || also === "mail" ? also : undefined);
  }
}

// The clock handed a case to the deputy on a breached date: the desk is told by its reminder, the raiser here.
// Not when the raiser is the new holder. The answer date stays.
function planHandedToRaiser(ev: PlanEvent, pl: Planner, kase: ReducedCase | undefined) {
  if (!(ev.type === "case.handed" && byClock(ev) && ev.payload.why === "deadline" && kase && ev.payload.to && kase.assigneeSeatId === (ev.payload.toRoleHolderId ?? null))) return;
  const raiser = kase.fromUserId ?? kase.history.find((h) => h.type === "case.raised")?.actorUserId ?? null;
  const p = raiser && !pl.usersOfSeat(ev.payload.toRoleHolderId).includes(raiser) ? pl.person(raiser) : undefined;
  if (!p) return;
  const t = createT(p.locale);
  pl.notify(p, {
    key: `loop:${ev.id}:${p.id}`, template: "loop.case.handed", locale: p.locale,
    subject: t("mail.passedRaiserSubject", { title: kase.title }),
    text: [`${p.name || t("mail.noticeHello")},`, "", t("mail.passedRaiserIntro", { actor: "NextUp", to: ev.payload.to }), "", pl.caseLink(kase.id)].join("\n"),
    link: pl.caseLink(kase.id), data: { eventId: ev.id, subjectId: ev.target },
  }, `loop:${ev.id}:${p.id}:app`, p.email, false);
}

/** A reminder fell due: its text to the audience its kind names (notify/areas/). */
function planReminder(ev: PlanEvent, ctx: PlanCtx, pl: Planner, kase: ReducedCase | undefined, kind: ReminderKind) {
  const template: ReminderTemplate = `reminder.${kind}`;
  const project = ctx.state.projects.find((p) => p.id === ev.target);
  // Who gets it, with which title, link and text input: the audience of this kind (notify/areas/).
  const uniq = (xs: string[]) => [...new Set(xs)];
  const audience = REMINDER_AUDIENCE[kind](ev, { state: ctx.state, people: ctx.people, caseLink: (id) => pl.caseLink(id), projectLink: (id) => pl.projectLink(id), usersOfSeat: pl.usersOfSeat, uniq, kase, project, dateOfDay: ctx.dateOfDay });
  // The day a reminder names: the day its fact fell due; for triage, the answer date the raiser was promised.
  const shownDay = audience?.day !== undefined ? audience.day : ev.payload.dueDay;
  for (const userId of audience?.users ?? []) {
    pl.mailTo(userId, template, `rem:${ev.id}:${userId}:app`, (p) => {
      const r = renderTemplate(template, p.locale, { name: p.name, title: audience?.title, day: shownDay, dueDate: typeof shownDay === "number" ? ctx.dateOfDay?.(shownDay) ?? null : null, days: ev.payload.check, link: audience?.link ?? "", ...(audience?.varsFor?.(userId) ?? {}) });
      return { key: `rem:${ev.id}:${userId}`, template, locale: p.locale, subject: r.subject, text: r.text, link: r.link, data: { eventId: ev.id, subjectId: ev.target, kind } };
    });
  }
}

/** The public events a webhook subscription asked for. A case whose raiser chose who sees it, and a project that came from one, stay inside the app. */
function planWebhooks(ev: PlanEvent, ctx: PlanCtx, pl: Planner, kase: ReducedCase | undefined) {
  const { state } = ctx;
  const sources = state.projects.find((p) => p.id === ev.target)?.sources ?? [];
  const closed = [kase, ...sources.map((id) => state.cases.find((c) => c.id === id))].some((c) => c && hasClosedAudience(c));
  for (const pe of closed ? [] : toPublicEvents(ev, state, ctx.companyId)) {
    for (const sub of ctx.subscriptions) {
      if (!sub.on || !sub.events.includes(pe.type)) continue;
      pl.push({
        key: `wh:${pe.id}:${sub.id}`, recipientUserId: null, address: sub.id, template: "webhook", locale: DEFAULT_LOCALE,
        subject: pe.type, text: "", link: null, data: { event: JSON.parse(JSON.stringify(pe)) } as Prisma.InputJsonValue,
      }, "webhook", null);
    }
  }
}

export function planNotices(ev: PlanEvent, ctx: PlanCtx): PlannedDraft[] {
  const pl = plannerFor(ev, ctx);
  const kase = ev.target ? ctx.state.cases.find((c) => c.id === ev.target) : undefined;
  if (ev.type === "case.raised" && kase && ev.target) planRaised(ev, ctx, pl, kase);
  if (LOOP_TYPES.has(ev.type)) planLoop(ev, ctx, pl);
  planHandedToRaiser(ev, pl, kase);
  if (ev.type === "clock.due" && ev.target && isReminder(ev.payload.kind)) planReminder(ev, ctx, pl, kase, ev.payload.kind);
  planWebhooks(ev, ctx, pl, kase);
  return pl.drafts;
}
