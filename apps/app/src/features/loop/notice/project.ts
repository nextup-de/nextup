// The project area of the loop mails: one builder per project.* event type. New ones go here, never in notice.ts.
import { usersOfRole } from "@/features/auth/identity";
import { hasClosedAudience } from "@/features/cases/visibility";
import { closingEvent } from "@/features/projects/close";
import { CONFIRM_DAYS, confirmerIds, unconfirmedOf } from "@/features/projects/confirm";
import { projectLabel } from "@/features/projects/selectors";
import type { ReducedProject } from "@/features/projects/types";
import type { MessageKey, T } from "@/i18n";
import { inDays, type NoticeBuilder, type NoticeBuilders, type NoticeCtx } from "./shared";
import { isHandle } from "@/lib/utils/format";

/** The roles an invitation is for, as the catalog names them. */
const INVITE_ROLES: Record<"sponsor" | "colead" | "member" | "contributor" | "follower", MessageKey> = {
  sponsor: "mail.inviteRoleSponsor",
  colead: "mail.inviteRoleColead",
  member: "mail.inviteRoleMember",
  contributor: "mail.inviteRoleContributor",
  follower: "mail.inviteRoleFollower",
};
/** The weekdays of a check-in, Monday to Friday (project.howwework). */
const WEEKDAYS: Record<number, MessageKey> = {
  1: "projectMove.weekday1", 2: "projectMove.weekday2", 3: "projectMove.weekday3", 4: "projectMove.weekday4", 5: "projectMove.weekday5",
};
/** How many of a draft's steps the kickoff mail lists. */
const KICKOFF_STEPS = 6;

const VERDICTS: Record<string, MessageKey> = { better: "projects.verdictBetter", same: "projects.verdictSame", worse: "projects.verdictWorse" };

type Person = string | null | undefined;
type Params = Record<string, string | number>;

/**
 * The mails about one project: every subject names its label and its title (`more` adds to them), and every text ends with its link.
 * To one person or to several; `send` leaves out nobodies, whoever did it and whoever has this mail already.
 */
function mailsAbout(project: ReducedProject, { send, projectLink }: Pick<NoticeCtx, "send" | "projectLink">) {
  return (to: Person | readonly Person[], subject: MessageKey, lines: (t: T) => string[], more: (t: T) => Params = () => ({})) => {
    const about = { label: projectLabel(project), title: project.title };
    for (const who of Array.isArray(to) ? to : [to]) {
      send(who, (t) => t(subject, { ...about, ...more(t) }), (t) => [...lines(t), "", projectLink(project)]);
    }
  };
}

/** A reason in a paragraph of its own, or nothing when none was given. */
const because = (t: T, key: MessageKey, why: string | undefined | null): string[] => (why ? ["", t(key, { why })] : []);

type Measure = ReducedProject["measures"][number];

/** " Scrap: 12 → 8 %": the result beside the baseline, or nothing without one. */
function againstBaseline({ baseline }: ReducedProject, m: Measure): string {
  if (!baseline || baseline.none) return "";
  const unit = baseline.unit ? " " + baseline.unit : "";
  return ` ${baseline.metric}: ${baseline.value} → ${m.value}${unit}`;
}

const rewardText = (t: T, r: ReducedProject["reward"]): string =>
  r?.rule === "thanks" || r?.amount == null ? t("mail.rewardThanks") : t("mail.rewardAmount", { amount: r.amount });

function closedResult(t: T, p: ReducedProject): string {
  const m = p.measures[p.measures.length - 1];
  if (!m) return t("mail.closedNoResult");
  const settled = m.confirmed || m.sourceKind === "system";
  const verdict = VERDICTS[m.verdict] ? t(VERDICTS[m.verdict]) : m.verdict;
  return t(settled ? "mail.closedResult" : "mail.closedResultOpen", { days: m.check, verdict, numbers: againstBaseline(p, m) });
}

/** How a closed project ended: its latest result against the baseline, and the recognition if there was one. */
function closedLines(t: T, p: ReducedProject): string[] {
  const result = `  ${closedResult(t, p)}`;
  const r = p.reward;
  if (!r) return [result];
  const reward = rewardText(t, r);
  return [result, `  ${r.note ? t("mail.closedRewardNote", { reward, note: r.note }) : t("mail.closedReward", { reward })}`];
}

function measured(t: T, p: ReducedProject, check: number | undefined): string {
  const m = p.measures.find((x) => x.check === check);
  if (!m) return t("mail.whatMeasuredNone");
  return t("mail.whatMeasured", { days: m.check, verdict: m.verdict, numbers: againstBaseline(p, m) });
}

/** The people a project's mails name by role: the team is the lead and the members, the raiser is whoever raised the idea. */
const teamOf = (p: ReducedProject): Person[] => [p.leadUserId, ...p.memberUserIds];
const managersOf = (people: NoticeCtx["people"]): string[] => people.filter((p) => p.manager).map((p) => p.id);

/** Who leads now, by the name the mail gives them. */
const leadNameOf = (project: ReducedProject, { pl, find }: Pick<NoticeCtx, "pl" | "find">): string =>
  find(project.leadUserId)?.name || pl.to || project.lead;

/** A new lead asks again: whoever was co-lead hears that it ended, and who leads now. */
const coLeadsEndedNotice: NoticeBuilder = (ctx) => {
  const { ev, project, find } = ctx;
  if (!project?.coLeadsEnded || project.coLeadsEnded.eventId !== ev.id) return;
  const mail = mailsAbout(project, ctx);
  for (const who of project.coLeadsEnded.userIds) {
    mail(who, "mail.coLeadOffSubject", (t) => [
      t("mail.coLeadOffIntro", { name: find(who)?.name ?? "" }),
      t("projectMove.handedOthersIntro", { name: leadNameOf(project, ctx), label: projectLabel(project) }),
    ]);
  }
};

const projectHandedNotice: NoticeBuilder = (ctx) => {
  const { ev, pl, project } = ctx;
  if (!project) return;
  const mail = mailsAbout(project, ctx);
  mail(project.leadUserId, "mail.leadSubject", (t) => [t("mail.handedIntro", { actor: ev.actor }), ...(pl.why ? ["", pl.why] : [])]);
  coLeadsEndedNotice(ctx);
  // The team (the old lead among them), the sponsor and the raiser hear who leads now, with the why.
  const name = leadNameOf(project, ctx);
  mail([...project.memberUserIds, project.sponsorUserId, ...project.authorUserIds], "projectMove.handedOthersSubject", (t) => [
    t("projectMove.handedOthersIntro", { name, label: projectLabel(project) }), ...because(t, "projectMove.handedWhy", pl.why),
  ], () => ({ name }));
};

const projectStoppedNotice: NoticeBuilder = (ctx) => {
  const { ev, project } = ctx;
  // The lead, the team, who raised the idea and the sponsor hear that it stopped, and why. Only the stop that
  // took effect: one after the reward, or a second one, changed nothing (features/projects/reduce.ts).
  const stop = project?.history.find((e) => e.type === "project.stopped");
  if (!project?.stopped || (ev.id !== undefined && stop?.id !== ev.id)) return;
  const why = project.stopped.why;
  mailsAbout(project, ctx)([...teamOf(project), ...project.authorUserIds, project.sponsorUserId], "mail.stoppedSubject", (t) => [
    t("mail.stoppedIntro", { actor: ev.actor }), "", `  ${why}`, "", t("mail.stoppedIdea"),
  ]);
};

const projectLeadAnsweredNotice: NoticeBuilder = (ctx) => {
  const { ev, pl, project } = ctx;
  coLeadsEndedNotice(ctx);
  // A decline, or a lapse the clock wrote: the draft is back with the decider, who leads it now.
  if (!project?.draft || pl.take !== false || project.deciderUserId === null || project.leadUserId !== project.deciderUserId) return;
  mailsAbout(project, ctx)(project.deciderUserId, "mail.draftBackSubject", (t) => [
    pl.lapsed === true ? t("mail.draftBackLapsed") : t("mail.draftBackDeclined", { name: ev.actor }),
    ...because(t, "mail.draftBackReason", pl.reason),
  ]);
};

const projectInvitedNotice: NoticeBuilder = (ctx) => {
  const { ev, state, pl, project, send, projectLink } = ctx;
  if (!project?.draft || !pl.userId) return;
  const role = pl.role;
  // Only an invitation the reducer took (a refused one is not told).
  if (role === "follower") {
    if (!project.followerUserIds.includes(pl.userId)) return;
    mailsAbout(project, ctx)(pl.userId, "mail.followSubject", (t) => [t("mail.followIntro", { actor: ev.actor }), "", `  ${project.title}`]);
    return;
  }
  const invite = project.invites.find((i) => i.userId === pl.userId && i.role === role && (ev.id === undefined || i.id === ev.id));
  if (!invite) return;
  // Inviting on a private or custom idea lets the person read it: the mail says so.
  const closed = state.cases.some((c) => project.sources.includes(c.id) && hasClosedAudience(c));
  const about = { label: projectLabel(project), title: project.title };
  send(invite.userId, (t) => t("mail.inviteSubject", about), (t) => [
    t("mail.inviteIntro", { ...about, actor: ev.actor, role: t(INVITE_ROLES[invite.role]) }),
    ...(closed ? ["", t("mail.inviteReadsIdea")] : []), "", t("mail.inviteNext"), projectLink(project),
  ]);
};

type Invite = ReducedProject["invites"][number];

/** A yes: the raiser hears who joined, unless they raised it under a handle: an anonymous raiser stays anonymous and is not mailed. */
function inviteAccepted(project: ReducedProject, invite: Invite, ctx: NoticeCtx) {
  const mail = mailsAbout(project, ctx);
  const nameIn = (t: T) => ctx.find(invite.userId)?.name || t("mail.someone");
  // A co-lead gets some of the lead's rights: the lead hears the moment they count.
  if (invite.role === "colead") mail(project.leadUserId, "mail.coLeadOnSubject", (t) => [t("mail.coLeadOnIntro", { name: nameIn(t) })]);
  const raisers = ctx.state.cases.filter((c) => project.sources.includes(c.id) && !isHandle(c.from)).map((c) => c.fromUserId);
  mail(raisers, "mail.inviteAcceptedSubject", (t) => [t("mail.inviteAcceptedIntro", { name: nameIn(t), role: t(INVITE_ROLES[invite.role]) })]);
}

const projectInviteAnsweredNotice: NoticeBuilder = (ctx) => {
  const { pl, project, find } = ctx;
  if (!project?.draft) return;
  const answered = (i: Invite) => (pl.inviteId !== undefined ? i.id === pl.inviteId : i.userId === pl.userId && i.state !== "pending");
  const invite = project.invites.find(answered);
  if (!invite) return;
  if (invite.state === "accepted") return inviteAccepted(project, invite, ctx);
  if (invite.state !== "declined" && invite.state !== "lapsed") return;
  // A decline or a lapse: the lead hears it, with the reason.
  const lapsed = invite.state === "lapsed";
  mailsAbout(project, ctx)(project.leadUserId, lapsed ? "mail.inviteLapsedSubject" : "mail.inviteDeclinedSubject", (t) => {
    const who = { name: find(invite.userId)?.name || t("mail.someone"), role: t(INVITE_ROLES[invite.role]) };
    return lapsed
      ? [t("mail.inviteLapsedIntro", who)]
      : [t("mail.inviteDeclinedIntro", who), ...because(t, "mail.inviteReason", invite.reason)];
  });
};

const projectStartMovedNotice: NoticeBuilder = (ctx) => {
  const { ev, state, pl, project } = ctx;
  // The seat above kept the draft with a new start day: the lead is told which.
  if (!project?.draft || typeof pl.dueDay !== "number" || project.startDay !== pl.dueDay) return;
  const days = pl.dueDay - state.day;
  // The lead picked it themselves: the one who said yes is told instead.
  const own = (ev.actorUserId ?? null) !== null && ev.actorUserId === project.leadUserId;
  mailsAbout(project, ctx)(own ? project.deciderUserId : project.leadUserId, "mail.startMovedSubject", (t) => [
    t("mail.startMovedIntro", { actor: ev.actor, when: inDays(t, days) }), ...because(t, "mail.startMovedWhy", pl.why),
  ]);
};

const projectMemberNotice: NoticeBuilder = (ctx) => {
  const { ev, pl, project, find } = ctx;
  if (!project) return;
  const mail = mailsAbout(project, ctx);
  const name = find(pl.userId)?.name || pl.name || "";
  // Someone left the team with their open steps unassigned: the lead hears it once.
  if (pl.on === false && pl.unassign === true) {
    mail(project.leadUserId, "projectMove.leftSubject", (t) => [t("projectMove.leftIntro", { name })], () => ({ name }));
    return;
  }
  // The co-lead role taken back: the co-lead hears it, not a second welcome. Who put it down themselves: the lead does.
  if (pl.coLead !== undefined) {
    const to = ev.actorUserId === pl.userId ? project.leadUserId : pl.userId;
    mail(to, "mail.coLeadOffSubject", (t) => [t("mail.coLeadOffIntro", { name })]);
    return;
  }
  if (pl.on !== false && pl.userId) mail(pl.userId, "mail.memberSubject", (t) => [t("mail.memberIntro", { actor: ev.actor })]);
};

/** The project is closed: one summary to the lead, the team, the raiser, the sponsor and the followers. */
function closedSummary(project: ReducedProject, ctx: NoticeCtx) {
  const everyone = [...teamOf(project), ...project.authorUserIds, project.sponsorUserId, ...project.followerUserIds];
  mailsAbout(project, ctx)(everyone, "mail.closedSubject", (t) => [t("mail.closedIntro"), "", ...closedLines(t, project)]);
}

/** This event closes the project: the summary goes out in place of the author's step mail for the same event. */
const closesProject = (project: ReducedProject, { ev, state }: NoticeCtx): boolean =>
  ev.id !== undefined && closingEvent(project, state.rules)?.id === ev.id;

const projectMeasureConfirmedNotice: NoticeBuilder = (ctx) => {
  const { pl, project } = ctx;
  if (!project) return;
  if (closesProject(project, ctx)) closedSummary(project, ctx);
  // The lead and the raiser hear every confirmation; one mail each, so the summary above already told them when it closed the project.
  mailsAbout(project, ctx)([project.leadUserId, ...project.authorUserIds], "projectResult.mailConfirmedSubject", (t) => [
    t("projectResult.mailConfirmedIntro", { label: projectLabel(project), what: measured(t, project, pl.check) }),
  ]);
};

/** A typed result needs a second person: who may confirm it is asked. */
function askToConfirm(project: ReducedProject, ctx: NoticeCtx) {
  const { state, pl, people } = ctx;
  const waiting = unconfirmedOf(project).find((x) => x.check === pl.check);
  if (!waiting) return;
  const deputyRoleId = state.routes.find((r) => r.id === project.routeId)?.deputyRoleId ?? null;
  const confirmers = confirmerIds(project, waiting, deputyRoleId, state.seats, managersOf(people), "desk");
  mailsAbout(project, ctx)(confirmers, "mail.confirmSubject", (t) => [
    t("mail.confirmIntro", { name: waiting.measure.by, days: waiting.check, n: CONFIRM_DAYS }),
  ]);
}

/** The kickoff of a draft: the team, the sponsor and the followers hear the goal and the first steps with their owners. */
function kickoff(project: ReducedProject, ctx: NoticeCtx) {
  const { goal, checkInWeekday } = project;
  // The weekday the team agreed to check in on (project.howwework), when one was set.
  const weekday = checkInWeekday === null ? undefined : WEEKDAYS[checkInWeekday];
  const first = project.steps.slice(0, KICKOFF_STEPS);
  mailsAbout(project, ctx)([...project.memberUserIds, project.sponsorUserId, ...project.followerUserIds], "mail.kickoffSubject", (t) => {
    const stepLine = (s: (typeof first)[number]) => t("mail.kickoffStep", { text: s.text, owner: s.owner ?? t("mail.kickoffNoOwner") });
    return [
      t("mail.kickoffIntro", { actor: ctx.ev.actor }), "", `  ${project.title}`,
      ...(weekday ? [t("mail.kickoffRhythm", { weekday: t(weekday) })] : []),
      ...(goal ? ["", t("mail.kickoffGoal", { goal: goal.goal }), t("mail.kickoffDoneWhen", { doneWhen: goal.doneWhen })] : []),
      ...(first.length ? ["", t("mail.kickoffSteps"), ...first.map(stepLine)] : []),
    ];
  });
}

function recognised(t: T, { reward: r }: ReducedProject): string {
  const reward = rewardText(t, r);
  return r?.note ? t("mail.whatRecognisedNote", { reward, note: r.note }) : t("mail.whatRecognised", { reward });
}

/** The raiser's mail for a step their idea took: the step's name in the subject, what happened in the text. */
type StepNews = { step: MessageKey; what: (t: T, project: ReducedProject, check: number | undefined) => string };
const STARTED: StepNews = { step: "mail.stepStarted", what: (t) => t("mail.whatStarted") };
const DONE: StepNews = { step: "mail.stepDone", what: (t) => t("mail.whatDone") };
const MEASURED: StepNews = { step: "mail.stepMeasured", what: measured };
const REWARDED: StepNews = { step: "mail.stepRewarded", what: recognised };

/** The raiser's news of a step, after the summary when this event closed the project. */
function stepNews(project: ReducedProject, news: StepNews, ctx: NoticeCtx) {
  if (closesProject(project, ctx)) closedSummary(project, ctx);
  mailsAbout(project, ctx)(project.authorUserIds, "mail.stepSubject", (t) => [
    t("mail.stepIntro", { what: news.what(t, project, ctx.pl.check) }),
  ], (t) => ({ step: t(news.step) }));
}

const projectStartedNotice: NoticeBuilder = (ctx) => {
  const { project } = ctx;
  if (!project) return;
  stepNews(project, STARTED, ctx);
  if (project.draft && project.startedDay !== null) kickoff(project, ctx);
};

const projectDoneNotice: NoticeBuilder = (ctx) => {
  const { ev, project } = ctx;
  if (!project) return;
  stepNews(project, DONE, ctx);
  // The team and the sponsor hear it too; the raiser has the step mail above, so one mail each.
  mailsAbout(project, ctx)([...teamOf(project), project.sponsorUserId], "projectMove.doneSubject", (t) => [
    t("projectMove.doneIntro", { actor: ev.actor, label: projectLabel(project) }),
  ]);
};

const projectMeasuredNotice: NoticeBuilder = (ctx) => {
  const { project } = ctx;
  if (!project) return;
  // Asked first, so someone who is also an author gets the request, not the news.
  askToConfirm(project, ctx);
  stepNews(project, MEASURED, ctx);
};

const projectRewardedNotice: NoticeBuilder = (ctx) => {
  if (ctx.project) stepNews(ctx.project, REWARDED, ctx);
};

/** A new done-by date: the sponsor and the lead hear it, never whoever moved it. */
const projectDoneByMovedNotice: NoticeBuilder = (ctx) => {
  const { ev, state, pl, project } = ctx;
  if (!project || typeof pl.doneBy !== "number") return;
  const days = pl.doneBy - state.day;
  mailsAbout(project, ctx)([project.sponsorUserId, project.leadUserId], "projectMove.donebySubject", (t) => [
    t("projectMove.donebyIntro", { actor: ev.actor, label: projectLabel(project), when: inDays(t, days) }),
    ...because(t, "projectMove.donebyWhy", pl.why),
  ]);
};

/** A pause, with why and until when: the sponsor hears it. */
const projectPausedNotice: NoticeBuilder = (ctx) => {
  const { ev, state, pl, project } = ctx;
  if (!project || typeof pl.untilDay !== "number") return;
  const days = pl.untilDay - state.day;
  mailsAbout(project, ctx)(project.sponsorUserId, "projectMove.pausedSubject", (t) => [
    t("projectMove.pausedIntro", { actor: ev.actor, label: projectLabel(project), when: inDays(t, days) }),
    ...because(t, "projectMove.pausedWhy", pl.why),
  ]);
};

/** A pause ended early: the sponsor hears it. */
const projectResumedNotice: NoticeBuilder = (ctx) => {
  const { ev, project } = ctx;
  if (!project) return;
  mailsAbout(project, ctx)(project.sponsorUserId, "projectMove.resumedSubject", (t) => [
    t("projectMove.resumedIntro", { actor: ev.actor, label: projectLabel(project) }),
  ]);
};

/**
 * The lead's weekly update: a draft's sponsor, followers and raiser, a legacy project's team and raiser; never its
 * writer (send leaves the actor out), with the text itself in the mail.
 */
const projectUpdateNotice: NoticeBuilder = (ctx) => {
  const { ev, state, pl, project } = ctx;
  const text = pl.text?.trim();
  if (!project || !text) return;
  const audience = project.draft ? [project.sponsorUserId, ...project.followerUserIds] : teamOf(project);
  // The update of an accepted Report was drafted by the agent: the mail says so, and which role sent it. The role is the sender's seat role, by id.
  const sentBy = state.seats.find((s) => s.userId !== null && s.userId === (ev.actorUserId ?? null));
  const role = sentBy === undefined ? "" : state.approvals.roles.find((r) => r.id === sentBy.roleId)?.title ?? "";
  mailsAbout(project, ctx)([...audience, ...project.authorUserIds], "projectMove.updateSubject", (t) => [
    t("projectMove.updateIntro", { actor: ev.actor, label: projectLabel(project) }),
    ...(pl.aiDrafted === true ? [t(role ? "mail.updateDrafted" : "mail.updateDraftedPlain", { role })] : []),
    "", ...text.split(/\r?\n/).map((l) => `  ${l}`),
  ]);
};

/** The users of the desk that said yes: the route's owner role when someone holds it, else its deputy role. */
function deskUsers(state: NoticeCtx["state"], routeId: string | null): string[] {
  const route = state.routes.find((r) => r.id === routeId);
  const usersOf = (roleId: string | null | undefined) => (roleId ? usersOfRole(state.seats, roleId) : []);
  const owners = usersOf(route?.ownerRoleId);
  return owners.length > 0 ? owners : usersOf(route?.deputyRoleId);
}

/**
 * A leaver left a project without a lead: the sponsor, or without one the users of the desk that said yes, and the
 * team hear that a new lead is needed.
 */
const projectLeadVacatedNotice: NoticeBuilder = (ctx) => {
  const { state, pl, project } = ctx;
  if (!project) return;
  const bySponsor = project.sponsorUserId !== null;
  const team = project.memberUserIds.filter((u) => u !== pl.userId);
  mailsAbout(project, ctx)([...(bySponsor ? [project.sponsorUserId] : deskUsers(state, project.routeId)), ...team], "projectMove.vacatedSubject", (t) => [
    t(bySponsor ? "projectMove.vacatedIntroSponsor" : "projectMove.vacatedIntroDesk", { label: projectLabel(project) }),
  ]);
};

/** A claim of the reward: every manager hears it, and nobody hears who - an anonymous raiser stays anonymous. */
const projectClaimedNotice: NoticeBuilder = (ctx) => {
  const { project, people } = ctx;
  if (!project) return;
  mailsAbout(project, ctx)(managersOf(people), "projectResult.mailClaimedSubject", (t) => [
    t("projectResult.mailClaimedIntro", { label: projectLabel(project) }),
  ]);
};

/** A result sent back: the lead is told what to enter again and why; the second time every manager is, who confirm it now. */
const projectQuestionedNotice: NoticeBuilder = (ctx) => {
  const { pl, project, people } = ctx;
  if (!project) return;
  const managerOnly = project.measures.find((m) => m.check === pl.check)?.managerOnly === true;
  const lines = (intro: MessageKey) => (t: T) => [
    t(intro, { days: pl.check ?? "", label: projectLabel(project) }), ...because(t, "projectResult.mailWhy", pl.why?.trim()),
  ];
  const mail = mailsAbout(project, ctx);
  const SUBJECT = "projectResult.mailQuestionedSubject";
  mail(project.leadUserId, SUBJECT, lines(managerOnly ? "projectResult.mailQuestionedAgain" : "projectResult.mailQuestionedIntro"));
  if (managerOnly) mail(managersOf(people), SUBJECT, lines("projectResult.mailQuestionedManager"));
};

/** "Ask the sponsor": the asked person, else the users of the asked role's seats, with what is needed. */
const projectHelpAskedNotice: NoticeBuilder = (ctx) => {
  const { ev, state, pl, project } = ctx;
  if (!project) return;
  const ask = project.helpAsks.find((a) => ev.id !== undefined && a.id === ev.id) ?? project.helpAsks.findLast((a) => a.stepId === pl.stepId);
  if (!ask) return;
  const step = project.steps.find((s) => s.id === ask.stepId)?.text ?? "";
  const roleUsers = ask.toRoleId !== null ? usersOfRole(state.seats, ask.toRoleId) : [];
  mailsAbout(project, ctx)(ask.toUserId ?? roleUsers, "projectResult.mailHelpSubject", (t) => [
    t("projectResult.mailHelpIntro", { actor: ev.actor, label: projectLabel(project), step }), "", `  ${ask.text}`,
  ]);
};

/** A baseline confirmed by a second person: the lead may start. */
const projectBaselineConfirmedNotice: NoticeBuilder = (ctx) => {
  const { ev, project } = ctx;
  if (!project) return;
  mailsAbout(project, ctx)(project.leadUserId, "projectResult.mailBaselineSubject", (t) => [
    t("projectResult.mailBaselineIntro", { actor: ev.actor, label: projectLabel(project) }),
  ]);
};

export const PROJECT_NOTICES: NoticeBuilders = {
  "project.handed": projectHandedNotice,
  "project.stopped": projectStoppedNotice,
  "project.lead.answered": projectLeadAnsweredNotice,
  "project.invited": projectInvitedNotice,
  "project.invite.answered": projectInviteAnsweredNotice,
  "project.start.moved": projectStartMovedNotice,
  "project.member": projectMemberNotice,
  "project.started": projectStartedNotice,
  "project.done": projectDoneNotice,
  "project.measured": projectMeasuredNotice,
  "project.measure.confirmed": projectMeasureConfirmedNotice,
  "project.rewarded": projectRewardedNotice,
  // A project that keeps moving. project.howwework tells nobody.
  "project.lead.changed": projectHandedNotice,
  "project.doneby.moved": projectDoneByMovedNotice,
  "project.paused": projectPausedNotice,
  "project.resumed": projectResumedNotice,
  "project.update": projectUpdateNotice,
  "project.lead.vacated": projectLeadVacatedNotice,
  // A result that closes properly.
  "project.claimed": projectClaimedNotice,
  "project.measure.questioned": projectQuestionedNotice,
  "project.help.asked": projectHelpAskedNotice,
  "project.baseline.confirmed": projectBaselineConfirmedNotice,
};
