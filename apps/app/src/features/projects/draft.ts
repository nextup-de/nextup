// What the draft page reads off a project draft: the setup checklist, whether it may start, the
// start day, and per viewer which actions they may take. Pure: the project, the viewer and the reduced state in,
// plain facts out. Every right comes from the rules the server checks (./permissions); none is written down twice.
import { usersOfRole } from "@/features/auth/identity";
import type { Actor } from "@/features/cases/permissions";
import type { State } from "@/features/cases/reducer";
import { DEFAULT_LOCALE, type Locale } from "@/i18n";
import { mayAppendProject } from "./permissions";
import { baselineNeedsConfirm } from "./result";
import type { Invite, ReducedProject } from "./types";

type ChecklistState = "done" | "open";

export type DraftView = {
  checklist: { lead: ChecklistState; template: ChecklistState; team: ChecklistState; goal: ChecklistState; baseline: ChecklistState };
  /** The lead has taken it, the goal with its done-when is set and the baseline is set - and, where a reward is possible, confirmed by a second person. Says nothing about who may press start. */
  canStart: boolean;
  /** The baseline number waits for a second person before the start, because a reward is possible. */
  baselineWaits: boolean;
  /** The day the start is expected; null while the lead has not taken the draft. */
  startDay: number | null;
  /** Past the start day and still a draft: it went to the seat above. */
  late: boolean;
  may: {
    answerLead: boolean;
    pickTemplate: boolean;
    invite: boolean;
    /** The viewer has an invitation of their own to answer. */
    answerInvite: boolean;
    setGoal: boolean;
    setBaseline: boolean;
    /** The viewer may confirm the baseline number: the sponsor, the route's deputy, a manager where neither exists - never the lead or who typed it. */
    confirmBaseline: boolean;
    start: boolean;
    moveStart: boolean;
  };
};

/** The invitation of this person that waits for an answer, the oldest first; null when none does. */
export function pendingInviteOf(p: ReducedProject, userId: string | null): Invite | null {
  if (userId === null) return null;
  return p.invites.filter((i) => i.userId === userId && i.state === "pending").sort((a, b) => a.day - b.day)[0] ?? null;
}

/**
 * Who a baseline that waits for a second person waits for, by user id, so the page can name them (display only - whether
 * someone may confirm is mayAppendProject's call): the accepted sponsor, else the holders of the route's deputy role, never the lead
 * or who typed it. Empty when nobody is there: then a manager confirms it.
 */
export function baselineWaitsFor(p: ReducedProject, state: Pick<State, "rules" | "routes" | "seats">): string[] {
  if (!baselineNeedsConfirm(p, state.rules)) return [];
  const not = new Set([p.leadUserId, p.baseline?.byUserId ?? null]);
  if (p.sponsorUserId !== null && !not.has(p.sponsorUserId)) return [p.sponsorUserId];
  const deputyRole = state.routes.find((r) => r.id === p.routeId)?.deputyRoleId ?? null;
  return deputyRole === null ? [] : [...new Set(usersOfRole(state.seats, deputyRole))].filter((id) => !not.has(id));
}

/** A draft that has not started and is not closed: what the draft page is for. */
const isOpenDraftOf = (p: ReducedProject): boolean => p.draft && p.status === "planning";

/** The setup checklist. A baseline that waits for a second person (where a reward is possible) is still open. */
function checklistOf(p: ReducedProject, baselineWaits: boolean): DraftView["checklist"] {
  const step = (done: boolean): ChecklistState => (done ? "done" : "open");
  return {
    lead: step(p.leadState === "taken"),
    template: step(p.template !== null),
    team: step(p.invites.some((i) => i.state === "accepted") || p.memberUserIds.length > 0 || p.sponsorUserId !== null || p.followerUserIds.length > 0),
    goal: step(p.goal !== null),
    baseline: step(p.baseline !== null && !baselineWaits),
  };
}

export function draftView(p: ReducedProject, viewer: Actor, state: State, locale: Locale = DEFAULT_LOCALE): DraftView {
  const ok = (type: string, payload: Parameters<typeof mayAppendProject>[1]["payload"] = {}) =>
    mayAppendProject(viewer, { type, target: p.id, payload }, state, locale).ok;
  const invite = pendingInviteOf(p, viewer.userId ?? null);
  const baselineWaits = baselineNeedsConfirm(p, state.rules);
  const checklist = checklistOf(p, baselineWaits);
  const open = isOpenDraftOf(p);
  const canStart = open && [checklist.lead, checklist.goal, checklist.baseline].every((x) => x === "done");
  return {
    checklist,
    canStart,
    baselineWaits,
    startDay: p.startDay,
    late: open && p.startDay !== null && state.day > p.startDay,
    may: {
      answerLead: open && p.leadState === "pending" && ok("project.lead.answered", { take: true }),
      pickTemplate: ok("project.template", { key: p.template?.key ?? "quick-win", version: p.template?.version ?? 1 }),
      invite: ok("project.invited", { userId: "-", role: "member" }),
      answerInvite: invite !== null && ok("project.invite.answered", { inviteId: invite.id, take: false }),
      setGoal: ok("project.goal", { goal: "-".repeat(3), doneWhen: "-".repeat(3) }),
      setBaseline: ok("project.baseline", { none: true, why: "-" }),
      confirmBaseline: baselineWaits && ok("project.baseline.confirmed", p.baseline?.eventId ? { baselineEventId: p.baseline.eventId } : {}),
      start: canStart && ok("project.started"),
      moveStart: open && ok("project.start.moved", { dueDay: state.day + 1, why: "-" }),
    },
  };
}
