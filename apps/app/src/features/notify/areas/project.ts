// The project area of the notify registries: the project events that mail, the project reminders (lead, invite
// and draft of a project draft included) with their text and audience, and which of them are a duty. New ones go in this file,
// never to the composers (plan.ts, digest.ts, templates.ts, channels.ts).
import type { CaseEventType } from "@/features/cases/events";
import { DRAFT_UP_DAYS } from "@/features/clock/kinds/project";
import { rewardEpisodeOf } from "@/features/due/kinds/project";
import { confirmerIds, unconfirmedOf } from "@/features/projects/confirm";
import type { ReducedProject } from "@/features/projects/types";
import type { MessageKey } from "@/i18n";
import type { PlanEvent, ReminderAudienceFn, ReminderCtx, ReminderTextFn, TemplateInput } from "./shared";

/** The project events that become loop notices (`loop.<type>`). */
export const PROJECT_LOOP_TYPES = [
  "project.handed", "project.member", "project.started", "project.done", "project.measured", "project.measure.confirmed", "project.rewarded", "project.stopped",
  "project.lead.answered", "project.invited", "project.invite.answered", "project.start.moved",
  // A project that keeps moving.
  "project.doneby.moved", "project.paused", "project.resumed", "project.howwework", "project.update", "project.lead.vacated", "project.lead.changed",
  // A result that closes properly: a claim told nobody before.
  "project.measure.questioned", "project.baseline.confirmed", "project.help.asked", "project.claimed",
] as const satisfies readonly CaseEventType[];

/** The loop templates of the project events, as the profile's switches name them. */
export const PROJECT_LOOP_TEMPLATES: readonly string[] = PROJECT_LOOP_TYPES.map((t) => `loop.${t}`);

/** Templates added after people set their switches, each with the older one it follows (see notify/digest.ts FOLLOWS). */
export const PROJECT_FOLLOWS: Record<string, string> = {
  "reminder.confirm": "reminder.measure", "loop.project.measure.confirmed": "loop.project.measured",
  "loop.project.stopped": "loop.project.done",
  // The project draft: an opt-out of the project mails covers the new ones until the person chooses again.
  "loop.project.lead.answered": "loop.project.member", "loop.project.invited": "loop.project.member",
  "loop.project.invite.answered": "loop.project.member", "loop.project.start.moved": "loop.project.member",
  "reminder.lead": "reminder.start", "reminder.invite": "reminder.start", "reminder.draft": "reminder.start",
  // A project that keeps moving: the same opt-out covers the new loop notices and reminders.
  "loop.project.doneby.moved": "loop.project.member", "loop.project.paused": "loop.project.member", "loop.project.resumed": "loop.project.member",
  "loop.project.howwework": "loop.project.member", "loop.project.update": "loop.project.member", "loop.project.lead.vacated": "loop.project.member",
  "loop.project.lead.changed": "loop.project.member",
  "reminder.late": "reminder.start", "reminder.blocked": "reminder.start", "reminder.quiet": "reminder.start",
  "reminder.stalled": "reminder.start", "reminder.update": "reminder.start", "reminder.vacant": "reminder.start",
  // A result that closes properly: an opt-out of the result notices covers the new ones; the reward reminder follows the confirm reminder.
  "loop.project.measure.questioned": "loop.project.measured", "loop.project.baseline.confirmed": "loop.project.measured",
  "loop.project.help.asked": "loop.project.measured", "loop.project.claimed": "loop.project.measured",
  "reminder.reward": "reminder.confirm",
};

export const PROJECT_REMINDER_KINDS = [
  "start", "measure", "confirm", "lead", "invite", "draft", "late", "blocked", "quiet", "stalled", "update", "vacant", "reward",
] as const;
type ProjectReminderKind = (typeof PROJECT_REMINDER_KINDS)[number];

/** Which subject and intro a reminder has; both may name the title, the day and the step, and the mail ends with the way to the project. */
type Words = (input: TemplateInput) => { subject: MessageKey; intro: MessageKey };
const projectReminder = (words: Words, withTitle: boolean): ReminderTextFn => (input, t, compose, { title, when, days, url }) => {
  const { subject, intro } = words(input);
  const named = { title, project: title, when, days, step: input.step ?? "", why: input.why ?? "" };
  return compose(t(subject, named), t(intro, named), t("mail.reminderOpenProject", { url }), withTitle);
};
/** A reminder whose mail shows the project's title on a line of its own. */
const titled = (subject: MessageKey, intro: MessageKey) => projectReminder(() => ({ subject, intro }), true);
/** A reminder whose intro names the project itself. */
const inline = (subject: MessageKey, intro: MessageKey) => projectReminder(() => ({ subject, intro }), false);

/** The render entries of the project reminders. */
export const PROJECT_REMINDER_TEXTS: Record<`reminder.${ProjectReminderKind}`, ReminderTextFn> = {
  "reminder.start": titled("mail.reminderStartSubject", "mail.reminderStartIntro"),
  "reminder.measure": titled("mail.reminderMeasureSubject", "mail.reminderMeasureIntro"),
  "reminder.confirm": projectReminder(({ reader }) => ({
    subject: "mail.reminderConfirmSubject", intro: reader === "above" ? "mail.reminderConfirmAbove" : "mail.reminderConfirmIntro",
  }), true),
  "reminder.lead": titled("mail.reminderLeadSubject", "mail.reminderLeadIntro"),
  "reminder.invite": titled("mail.reminderInviteSubject", "mail.reminderInviteIntro"),
  // The lead is told the start day has passed; the seat above is asked what to do with the draft.
  "reminder.draft": projectReminder(({ reader }) => (reader === "above"
    ? { subject: "mail.reminderDraftAboveSubject", intro: "mail.reminderDraftAbove" }
    : { subject: "mail.reminderDraftSubject", intro: "mail.reminderDraftLead" }), true),
  // A project that keeps moving. The step and its reason come from the audience below, never from a label.
  "reminder.late": inline("projectMove.reminderLateSubject", "projectMove.reminderLateIntro"),
  "reminder.blocked": inline("projectMove.reminderBlockedSubject", "projectMove.reminderBlockedIntro"),
  "reminder.quiet": inline("projectMove.reminderQuietSubject", "projectMove.reminderQuietIntro"),
  "reminder.stalled": inline("projectMove.reminderStalledSubject", "projectMove.reminderStalledIntro"),
  "reminder.update": inline("projectMove.reminderUpdateSubject", "projectMove.reminderUpdateIntro"),
  "reminder.vacant": inline("projectMove.reminderVacantSubject", "projectMove.reminderVacantIntro"),
  // A result that closes properly: a reward that fell due is still waiting; every manager is reminded once.
  "reminder.reward": inline("projectResult.reminderRewardSubject", "projectResult.reminderRewardIntro"),
};

type Audience = NonNullable<ReturnType<ReminderAudienceFn>>;
/** Who a reminder of a project goes to; the mail always names the project and opens it. No project, no reminder. */
const aboutProject = (
  who: (project: ReducedProject, ev: PlanEvent, ctx: ReminderCtx) => Omit<Audience, "title" | "link">,
): ReminderAudienceFn => (ev, ctx) => {
  const { project, projectLink } = ctx;
  return project ? { title: project.title, link: projectLink(project.id), ...who(project, ev, ctx) } : null;
};

/** The people a movement fact names: its user and the users of its seat, once each. */
const factPeople = (ev: PlanEvent, { usersOfSeat, uniq }: ReminderCtx): string[] =>
  uniq([...(ev.payload.userId ? [ev.payload.userId] : []), ...usersOfSeat(ev.payload.toRoleHolderId)]);

/** The project's lead, when it has one. */
const leadOf = (project: ReducedProject): string[] => (project.leadUserId ? [project.leadUserId] : []);
const managersOf = (people: ReminderCtx["people"]): string[] => people.filter((p) => p.manager).map((p) => p.id);
/** A draft nobody has started or stopped. */
const openDraft = (p: ReducedProject): boolean => p.draft && p.startedDay === null && p.stopped === null;
/** The day a quiet or stalled project was to be done by. */
const byDoneBy = aboutProject((project, ev, ctx) => ({ users: factPeople(ev, ctx), day: project.doneBy ?? ev.payload.dueDay }));
const toFactPeople = aboutProject((_project, ev, ctx) => ({ users: factPeople(ev, ctx) }));

/** The reminders of a project that keeps moving: late, blocked, quiet, stalled, update and vacant. */
export const PROJECT_MOVE_REMINDER_AUDIENCE: Record<"late" | "blocked" | "quiet" | "stalled" | "update" | "vacant", ReminderAudienceFn> = {
  // The step the fact names, while it is still open; its due day is the one the text says was missed.
  late: aboutProject((project, ev, ctx) => {
    const step = project.steps.find((s) => s.id === ev.payload.stepId);
    const open = step !== undefined && step.column !== "done";
    return { users: open ? factPeople(ev, ctx) : [], day: step?.dueDay ?? ev.payload.dueDay, varsFor: () => ({ step: step?.text ?? "" }) };
  }),
  blocked: aboutProject((project, ev, ctx) => {
    const step = project.steps.find((s) => s.id === ev.payload.stepId);
    return {
      users: step?.column === "blocked" ? factPeople(ev, ctx) : [], day: step?.movedDay ?? ev.payload.dueDay,
      varsFor: () => ({ step: step?.text ?? "", why: step?.why ?? "" }),
    };
  }),
  quiet: byDoneBy,
  stalled: byDoneBy,
  update: toFactPeople,
  vacant: toFactPeople,
};

/**
 * The reward reminder: every manager, while the episode it was written for still stands - the reward is due, the project
 * runs on, and the result that made it due is still the latest. A fact of an episode that ended (paid, sent back, replaced) mails nobody.
 */
const rewardAudience = aboutProject((project, ev, { people }) => {
  const { originEventId } = ev.payload;
  const waiting = project.rewardDue && project.rewardDueDay !== null && project.status !== "stopped" && project.status !== "recognised";
  const standing = waiting && (originEventId === undefined || originEventId === rewardEpisodeOf(project));
  return { users: standing ? managersOf(people) : [], day: project.rewardDueDay };
});

/** The lead, and when the clock escalated a late one the users of the seat it named. */
const leadAndSeat = aboutProject((project, ev, { usersOfSeat, uniq }) => ({
  users: uniq([...leadOf(project), ...usersOfSeat(ev.payload.toRoleHolderId)]),
}));

/** Who gets each project reminder, with which title, link and text input. */
export const PROJECT_REMINDER_AUDIENCE: Record<ProjectReminderKind, ReminderAudienceFn> = {
  start: leadAndSeat,
  measure: leadAndSeat,
  // A result nobody confirmed in time: who may confirm it, or the seat above the clock passed it up to.
  confirm: aboutProject((project, ev, { state, people }) => {
    const waiting = unconfirmedOf(project).find((x) => x.check === ev.payload.check);
    const deputyRoleId = state.routes.find((r) => r.id === project.routeId)?.deputyRoleId ?? null;
    const above = !!ev.payload.toRoleHolderId;
    const level = above ? "above" : "desk";
    return {
      users: waiting ? confirmerIds(project, waiting, deputyRoleId, state.seats, managersOf(people), level) : [],
      ...(above ? { varsFor: () => ({ reader: "above" as const }) } : {}),
    };
  }),
  // Only while the draft still waits for the lead's answer.
  lead: aboutProject((project) => ({ users: openDraft(project) && project.leadState === "pending" ? leadOf(project) : [] })),
  // The invitation the fact names, while nobody answered it; a fact without an id names the person's one open invitation.
  invite: aboutProject((project, ev) => {
    const { userId, inviteId } = ev.payload;
    const open = project.invites.filter((i) => i.state === "pending" && i.userId === userId && (inviteId === undefined || i.id === inviteId));
    return { users: open.length === 1 ? [open[0].userId] : [] };
  }),
  // The lead and the seat the clock gave the draft to; the second reminder (check 3) goes to the seat only.
  draft: aboutProject((project, ev, { usersOfSeat, uniq }) => {
    const above = usersOfSeat(ev.payload.toRoleHolderId);
    const lead = ev.payload.check !== DRAFT_UP_DAYS ? leadOf(project) : [];
    return {
      users: openDraft(project) ? uniq([...lead, ...above]) : [],
      varsFor: (userId) => ({ reader: above.includes(userId) ? "above" : "lead" }),
    };
  }),
  ...PROJECT_MOVE_REMINDER_AUDIENCE,
  reward: rewardAudience,
};

/**
 * The project notices a person cannot switch off, only move between Teams and mail (a person waited for, or a start that is late;
 * a project that stalled or has no lead).
 */
export const PROJECT_DUTY_TEMPLATES = [
  "reminder.confirm", "reminder.start", "reminder.measure", "reminder.lead", "reminder.invite", "reminder.draft",
  "reminder.stalled", "reminder.vacant",
] as const;
