// Who may append which project.* event - the server's copy of the rules the project pages follow
// (docs/plans/2026-10-15_idea-to-project.md, "New events"). Called from features/cases/permissions.ts.
// Pure: the reduced state in, a verdict out.
import type { Actor, Verdict } from "@/features/cases/permissions";
import type { EventPayload } from "@/features/cases/events";
import type { State } from "@/features/cases/reducer";
import { translate, DEFAULT_LOCALE, type Locale, type MessageKey } from "@/i18n";
import { maySeeAgentTab } from "@/features/agent/permissions";
import { holdsRole, seatsOfRole, type Me } from "@/features/auth/identity";
import type { Route } from "@/features/company/types";
import { unmetApprovals } from "@/features/approvals/rights";
import { stepLabel } from "@/features/approvals/steps";
import { byClock } from "@/features/clock/actor";
import { isIssueKey } from "@/features/integrations/jira/settings";
import { PAUSE_MAX_DAYS } from "@/features/clock/kinds/project";
import { TEMPLATES } from "@/features/templates/library";
import { mayConfirm, unconfirmedOf } from "./confirm";
import { baselineNeedsConfirm, DROP_WHY_MAX, HELP_TEXT_MAX, openStepsOf, QUESTION_WHY_MAX, revisionMatches } from "./result";
import { isMeasureSource, readImpact } from "./measure-source";
import { untouchedStepOf } from "./reduce";
import { checkInDayOf, previousCheckInDayOf } from "./rhythm";
import { hasClosedAudience } from "@/features/cases/visibility";
import { STEP_COLUMNS, SYNC_SYSTEMS, type CheckDue, type InviteRole, type Measure, type ReducedProject, type ToolKind, type ToolInstance } from "./types";

import { canAddTool, fitsEvent, LIMITS, PAGE_ICON_KEYS, pagesOf, SINGLE_KINDS, TOOL_KINDS } from "./pages";

const OK: Verdict = { ok: true };

const text = (v: unknown, max = 2000): v is string => typeof v === "string" && v.trim().length > 0 && v.length <= max;
// A link ends up as <a href> on the board: only http(s), never javascript: or data: (same rule as the
// connectors' allow-list, features/integrations).
const webUrl = (v: unknown): v is string => typeof v === "string" && v.length <= 1000 && /^https?:\/\/\S+$/i.test(v);
/** A key said to be Jira's is an issue key ("NUP-12"): it goes into the sync's queries. No key, or another system's, is not judged here. */
const jiraKeyFits = (link: { system?: string; key?: unknown }): boolean =>
  link.system !== "jira" || link.key === undefined || link.key === "" || isIssueKey(link.key);
const ID = /^[A-Za-z0-9_-]{1,64}$/;
/** The columns a new step may start in: Blocked needs its reason, so a step only moves there. */
const STARTS: readonly string[] = ["todo", "doing", "done"];
const whole = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v);
const FIELD_KINDS = ["short", "long", "choice", "date"] as const;

const INVITE_ROLES: readonly InviteRole[] = ["sponsor", "colead", "member", "contributor", "follower"];
/** A line of `min` to `max` characters once trimmed (the goal and its done-when). */
const lineOf = (v: unknown, min: number, max: number): v is string => typeof v === "string" && v.trim().length >= min && v.length <= max;
const templateExists = (key: unknown, version: unknown): boolean =>
  typeof key === "string" && Object.prototype.hasOwnProperty.call(TEMPLATES, key) && Number.isInteger(version) &&
  TEMPLATES[key as keyof typeof TEMPLATES].some((t) => t.version === version);

/** Ids a client mints for a project or a step (features/cases/events newId). */
export const isProjectId = (v: unknown): v is string => typeof v === "string" && ID.test(v);

/** True only for the accepted sponsor of the project; nobody when it has none. */
export function isSponsor(p: Pick<ReducedProject, "sponsorUserId">, userId: string | null): boolean {
  return userId !== null && p.sponsorUserId === userId;
}

/**
 * The check-in day an update may be for: the latest check-in of the project that has arrived. The current week's when its
 * day is today or past, else the nearest earlier week's; null before the start or when there is none.
 */
function dueCheckInDay(p: ReducedProject, state: State): number | null {
  const current = checkInDayOf(p, state.day, state.clock);
  if (current === null) return null;
  return current <= state.day ? current : previousCheckInDayOf(p, current, state.clock);
}

/**
 * Who may name a new lead for a project that has none: its accepted sponsor (a sponsor who leads it counts as none),
 * a holder of the route's owner or deputy role (the desk that said yes), the decider, a manager, and the holder of the seat the
 * vacant fact (clock.due kind vacant, written after the lead left) escalated to. The project.lead.changed rule and the inbox item
 * both ask here, so no one is shown an action they cannot append.
 */
export function mayNameLead(p: ReducedProject, route: Route | null | undefined, who: { userId: string | null; me?: Me; manager: boolean }): boolean {
  if (p.leadVacatedDay === null) return false;
  if (who.manager) return true;
  const holds = (roleId: string | null) => who.me !== undefined && holdsRole(who.me, roleId);
  if (who.userId !== null && (p.deciderUserId === who.userId || (p.sponsorUserId === who.userId && p.sponsorUserId !== p.leadUserId))) return true;
  if (route && (holds(route.ownerRoleId ?? null) || holds(route.deputyRoleId ?? null))) return true;
  // The seat of the vacant fact that belongs to this vacancy: the latest one after the lead left.
  const left = p.history.findLastIndex((e) => e.type === "project.lead.vacated");
  const fact = p.history.findLast((e, i) => i > left && e.type === "clock.due" && e.payload.kind === "vacant");
  const seatId = fact?.payload.toRoleHolderId ?? null;
  return seatId !== null && who.me !== undefined && who.me.seatIds.includes(seatId);
}

/** How long after the yes the lead may put the start of a draft themselves; later than that is a manager's. */
export const START_MOVE_DAYS = 60;

export function mayAppendProject(actor: Actor, ev: { type: string; target: string | null; payload: EventPayload }, state: State, locale: Locale = DEFAULT_LOCALE): Verdict {
  const no = (key: MessageKey, params?: Record<string, string | number>): Verdict => ({ ok: false, error: translate(locale, key, params) });
  const p = ev.target ? state.projects.find((x) => x.id === ev.target) : undefined;
  if (!p) return no("projects.permNoProject");
  return (PROJECT_RULES.get(ev.type) ?? notAllowed)(projectCheck(actor, ev, state, p, no));
}

/** Is this user id the person who asks? By id, never by name (docs/IDENTITY.md); nobody without one. */
type IsMe = (userId: string | null) => boolean;
/** Does the person who asks hold a seat in this role? */
type HoldsRole = (roleId: string | null) => boolean;

/** What every project rule asks: the event, the project and who the actor is to it, worked out once per event. */
type ProjectCheck = ReturnType<typeof projectCheck>;
type ProjectRule = (c: ProjectCheck) => Verdict;

function projectCheck(
  actor: Actor, ev: { type: string; target: string | null; payload: EventPayload }, state: State, p: ReducedProject,
  no: (key: MessageKey, params?: Record<string, string | number>) => Verdict,
) {
  const uid = actor.userId ?? null;
  const isMe = (who: string | null) => uid !== null && who === uid;
  const holds: HoldsRole = (roleId) => actor.me !== undefined && holdsRole(actor.me, roleId);

  const isManager = actor.role === "manager";
  const managerInCharge = isManager && isInCharge(p, state, isMe, holds);
  const isLead = isMe(p.leadUserId) || managerInCharge;
  // The decider sets a draft up until the lead has taken it; then it is the lead's.
  const decider = p.draft && p.leadState === "pending" && isMe(p.deciderUserId);
  // On a running project a co-lead adds people, moves any step, pauses and resumes. Everything else of the lead stays with the lead:
  // stop, invitations, numbers, done, hand-over, removing others' steps.
  const coLead = p.status === "running" && isCoLead(p, uid);
  const onTeam = isLead || p.memberUserIds.some(isMe) || decider;
  // A sponsor who also leads the project counts as no sponsor.
  const sponsor = isSponsor(p, uid) && p.sponsorUserId !== p.leadUserId;
  const upSeat = holdsStalledSeat(p, holds);

  return {
    actor, ev, state, no, p, pl: ev.payload, uid, isMe, holds,
    isManager, managerInCharge, isLead, decider, coLead, onTeam, sponsor, upSeat,
    escalatedHolder: holdsEscalatedDraft(p, state, isMe),
    // Who answers for a running project: may hand it over or stop it.
    answers: isLead || sponsor || upSeat,
    clock: byClock({ actor: actor.name, actorUserId: uid }),
    // A draft is a project that a yes with draft: true opened; a project from before drafts has draft false.
    draft: p.draft,
    planning: p.status === "planning",
    live: p.status !== "stopped" && p.status !== "recognised",
    paused: p.pausedUntil !== null && state.day <= p.pausedUntil,
  };
}

/**
 * Is this project the manager's own (Kevin, 16 Nov 2026)? Only then they act as its lead: they decided it, sponsor it, hold the desk of
 * the route that said yes, are on its team, or accepted an invitation to work on it. Being a manager lets them see every project
 * (views.ts), not change it. The company-wide safety nets stay with every manager: moving an overdue draft's start, confirming a
 * baseline nobody else can, confirming results, rewards and naming a missing lead.
 */
function isInCharge(p: ReducedProject, state: State, isMe: IsMe, holds: HoldsRole): boolean {
  return isMe(p.deciderUserId) || isMe(p.sponsorUserId) || holdsRouteDesk(p, state, holds) || joinedWithoutCoLead(p, isMe) || acceptedToWork(p, isMe);
}

/** Does the person hold the owner or the deputy role of the project's route? */
function holdsRouteDesk(p: ReducedProject, state: State, holds: HoldsRole): boolean {
  const route = (state.routes ?? []).find((r) => r.id === p.routeId);
  return route !== undefined && (holds(route.ownerRoleId ?? null) || holds(route.deputyRoleId ?? null));
}

/** Is the person on the team, and not only because a co-lead added them? A co-lead cannot put a manager in charge. */
const joinedWithoutCoLead = (p: ReducedProject, isMe: IsMe): boolean =>
  p.memberUserIds.some(isMe) && !(p.addedByCoLeadUserIds ?? []).some(isMe);

/** Did the person accept an invitation to work on the project? Following it is not working on it. */
const acceptedToWork = (p: ReducedProject, isMe: IsMe): boolean =>
  (p.invites ?? []).some((i) => isMe(i.userId) && i.state === "accepted" && i.role !== "follower");

/** Is this person a co-lead: the lead asked them, they took it, and they are still on the team? */
const isCoLead = (p: ReducedProject, userId: string | null | undefined): boolean =>
  typeof userId === "string" && p.memberUserIds.includes(userId) && (p.coLeadUserIds ?? []).includes(userId);

/** Was this person invited in this role, and did they accept or not answer yet? */
const askedAs = (p: ReducedProject, userId: string, role: InviteRole): boolean =>
  (p.invites ?? []).some((i) => i.userId === userId && i.role === role && (i.state === "pending" || i.state === "accepted"));

/** Does the person sit in the seat a late draft was escalated to? While that stands they may keep it, hand it on or stop it. */
function holdsEscalatedDraft(p: ReducedProject, state: State, isMe: IsMe): boolean {
  const up = p.escalated;
  if (!p.draft || p.status !== "planning" || up === null || up.what !== "draft" || !up.live || up.toSeatId === null) return false;
  return isMe(state.seats.find((s) => s.id === up.toSeatId)?.userId ?? null);
}

/** Does the person hold the role a stalled project was escalated to? While that stands they may stop it, hand it over and move its done-by day. */
const holdsStalledSeat = (p: ReducedProject, holds: HoldsRole): boolean =>
  p.escalated !== null && p.escalated.what === "stalled" && p.escalated.live && holds(p.escalated.toRoleId);

const notAllowed: ProjectRule = ({ no }) => no("projects.permNotAllowed");

function onPageOrTool(c: ProjectCheck): Verdict {
  const { no, pl, live, onTeam } = c;
  if (!onTeam) return no("projectPages.permPageWho");
  if (!live) return no("projectPages.permPageClosed");
  if (!fitsEvent(pl)) return no("projectPages.permEventTooLong");
  return (PAGE_RULES.get(c.ev.type) ?? pageUnknown)(pageCheck(c));
}

/** What every page and tool rule asks: the project's pages and tools as they are, and the helpers they share. */
type PageCheck = ReturnType<typeof pageCheck>;

function pageCheck(c: ProjectCheck) {
  const { actor, state, no, p, pl, uid } = c;
  // Defaults and hidden Agent tools count towards every limit before the first page event too.
  const pages = pagesOf(p, { agent: true });
  const tools = pages.flatMap((page) => page.tools);
  const removed = p.removed.filter((item) => state.day - item.day <= LIMITS.removedDays);
  const agent = maySeeAgentTab({ userId: uid, role: actor.role, me: actor.me }, p).ok;
  const page = pages.find((x) => x.id === pl.pageId);
  const tool = tools.find((x) => x.id === pl.toolId);
  const validTitle = (v: unknown) => lineOf(v, LIMITS.titleMin, LIMITS.titleMax);
  const validKind = (v: unknown): v is ToolKind => (TOOL_KINDS as readonly unknown[]).includes(v);
  const hasAgent = (items: readonly Pick<ToolInstance, "kind">[]) => items.some((x) => x.kind === "agent");
  const idExists = (id: string) => pages.some((x) => x.id === id) || tools.some((x) => x.id === id)
    || removed.some((x) => x.page?.id === id || x.tool?.id === id || x.page?.tools.some((t) => t.id === id))
    || Object.values(p.merges).some((x) => x.from.id === id || x.toolIds.includes(id));
  const beforePage = () => pl.before === undefined || pl.before === null || pages.some((x) => x.id === pl.before);
  const beforeTool = (items: readonly ToolInstance[]) => pl.before === undefined || pl.before === null || items.some((x) => x.id === pl.before);
  const checkTools = (items: readonly Pick<ToolInstance, "kind">[]): Verdict => {
    if (!agent && hasAgent(items)) return no("projectPages.permToolAgent");
    if (SINGLE_KINDS.some((kind) => items.filter((x) => x.kind === kind).length + tools.filter((x) => x.kind === kind).length > 1)) return no("projectPages.permToolOnce");
    return OK;
  };
  return { ...c, pages, tools, removed, agent, page, tool, validTitle, validKind, hasAgent, idExists, beforePage, beforeTool, checkTools };
}

const pageUnknown = ({ no }: PageCheck): Verdict => no("projectPages.permPageUnknown");

function onPageAdded({ no, pl, pages, validTitle, validKind, idExists, beforePage, checkTools }: PageCheck): Verdict {
  if (!isProjectId(pl.pageId)) return no("projectPages.permPageUnknown");
  if (idExists(pl.pageId)) return no("projectPages.permPageExists");
  if (!validTitle(pl.title)) return no("projectPages.permPageTitle");
  if (!(PAGE_ICON_KEYS as readonly unknown[]).includes(pl.icon)) return no("projectPages.permPageIcon");
  if (!Array.isArray(pl.tools) || pl.tools.some((x) => !x || !validKind(x.kind))) return no("projectPages.permToolKind");
  if (pages.length >= LIMITS.pages || pl.tools.length > LIMITS.tools) return no("projectPages.permPageLimit");
  const ids = new Set([pl.pageId]);
  for (const item of pl.tools) {
    if (ids.has(item.toolId) || idExists(item.toolId)) return no("projectPages.permPageExists");
    if (!isProjectId(item.toolId)) return no("projectPages.permToolUnknown");
    ids.add(item.toolId);
    if (item.title !== undefined && !validTitle(item.title)) return no("projectPages.permPageTitle");
    if (item.content !== undefined && typeof item.content !== "string") return no("projectPages.permToolUnknown");
  }
  if (!beforePage()) return no("projectPages.permPageUnknown");
  return checkTools(pl.tools);
}

function onPageEdited({ no, pl, page, validTitle }: PageCheck): Verdict {
  if (!page) return no("projectPages.permPageUnknown");
  if (pl.title !== undefined && !validTitle(pl.title)) return no("projectPages.permPageTitle");
  return pl.icon === undefined || (PAGE_ICON_KEYS as readonly unknown[]).includes(pl.icon) ? OK : no("projectPages.permPageIcon");
}

function onPageMoved({ no, pl, agent, page, hasAgent, beforePage }: PageCheck): Verdict {
  if (!page || pl.before === undefined || !beforePage()) return no("projectPages.permPageUnknown");
  return !agent && hasAgent(page.tools) ? no("projectPages.permToolAgent") : OK;
}

function onPageRemoved({ no, pages, agent, page, hasAgent }: PageCheck): Verdict {
  if (!page) return no("projectPages.permPageUnknown");
  if (page.id === "overview") return no("projectPages.permPageOverview");
  if (pages.length <= 1) return no("projectPages.permPageLast");
  return !agent && hasAgent(page.tools) ? no("projectPages.permToolAgent") : OK;
}

function onPageRestored({ no, pl, pages, tools, removed, page, checkTools }: PageCheck): Verdict {
  const item = removed.find((x) => x.page?.id === pl.pageId)?.page;
  if (!item) return no("projectPages.permPageUnknown");
  if (page || item.tools.some((x) => tools.some((t) => t.id === x.id))) return no("projectPages.permPageExists");
  if (pages.length >= LIMITS.pages || item.tools.length > LIMITS.tools) return no("projectPages.permPageLimit");
  return checkTools(item.tools);
}

function onToolAdded({ no, pl, pages, agent, page, validKind, idExists, beforeTool, checkTools }: PageCheck): Verdict {
  if (!page) return no("projectPages.permPageUnknown");
  if (typeof pl.toolId === "string" && idExists(pl.toolId)) return no("projectPages.permPageExists");
  if (!isProjectId(pl.toolId)) return no("projectPages.permToolUnknown");
  if (!validKind(pl.kind)) return no("projectPages.permToolKind");
  if (!beforeTool(page.tools)) return no("projectPages.permToolUnknown");
  const rights = checkTools([{ kind: pl.kind }]);
  if (!rights.ok) return rights;
  return canAddTool(pages, page, pl.kind, { agent }) ? OK : no("projectPages.permPageLimit");
}

function onToolMoved({ no, pl, pages, agent, tool, beforeTool }: PageCheck): Verdict {
  if (!tool) return no("projectPages.permToolUnknown");
  const into = pages.find((x) => x.id === pl.toPageId);
  if (!into) return no("projectPages.permPageUnknown");
  if (!beforeTool(into.tools)) return no("projectPages.permToolUnknown");
  if (!agent && tool.kind === "agent") return no("projectPages.permToolAgent");
  return into.tools.some((x) => x.id === tool.id) || into.tools.length < LIMITS.tools ? OK : no("projectPages.permPageLimit");
}

function onToolEdited({ no, pl, tool, validTitle }: PageCheck): Verdict {
  if (!tool) return no("projectPages.permToolUnknown");
  if (pl.title !== undefined && !validTitle(pl.title)) return no("projectPages.permPageTitle");
  if (pl.collapsed !== undefined && typeof pl.collapsed !== "boolean") return no("projectPages.permToolUnknown");
  if (pl.content !== undefined) {
    if (typeof pl.content !== "string") return no("projectPages.permToolUnknown");
    if (pl.baseRev !== tool.rev) return no("projectPages.permToolStale");
  }
  return OK;
}

function onToolRemoved({ no, agent, tool }: PageCheck): Verdict {
  if (!tool) return no("projectPages.permToolUnknown");
  return !agent && tool.kind === "agent" ? no("projectPages.permToolAgent") : OK;
}

function onToolRestored({ no, pl, pages, removed, tool, checkTools }: PageCheck): Verdict {
  const item = removed.find((x) => x.tool?.id === pl.toolId);
  if (!item?.tool) return no("projectPages.permToolUnknown");
  const into = pages.find((x) => x.id === item.pageId);
  if (!into) return no("projectPages.permPageUnknown");
  if (tool) return no("projectPages.permPageExists");
  if (into.tools.length >= LIMITS.tools) return no("projectPages.permPageLimit");
  return checkTools([item.tool]);
}

function onPageMerged({ no, p, pl, pages, agent, hasAgent }: PageCheck): Verdict {
  const sourcePage = pages.find((x) => x.id === pl.fromPageId);
  const into = pages.find((x) => x.id === pl.intoPageId);
  if (!sourcePage || !into || sourcePage === into) return no("projectPages.permPageUnknown");
  if (sourcePage.id === "overview") return no("projectPages.permPageOverview");
  if (!isProjectId(pl.mergeId)) return no("projectPages.permMergeUnknown");
  if (Object.hasOwn(p.merges, pl.mergeId)) return no("projectPages.permPageExists");
  if (!agent && hasAgent(sourcePage.tools)) return no("projectPages.permToolAgent");
  return sourcePage.tools.length + into.tools.length <= LIMITS.tools ? OK : no("projectPages.permPageLimit");
}

function onPageUnmerged({ no, p, pl, pages, tools, agent, hasAgent }: PageCheck): Verdict {
  if (typeof pl.mergeId !== "string" || !Object.hasOwn(p.merges, pl.mergeId)) return no("projectPages.permMergeUnknown");
  const merge = p.merges[pl.mergeId];
  const sourcePageId = merge.from.id;
  if (pages.some((x) => x.id === sourcePageId)) return no("projectPages.permPageExists");
  const moved = tools.filter((x) => merge.toolIds.includes(x.id));
  if (!agent && hasAgent(moved)) return no("projectPages.permToolAgent");
  return pages.length < LIMITS.pages && moved.length <= LIMITS.tools ? OK : no("projectPages.permPageLimit");
}

const PAGE_RULES = new Map<string, (c: PageCheck) => Verdict>([
  ["project.page.added", onPageAdded],
  ["project.page.edited", onPageEdited],
  ["project.page.moved", onPageMoved],
  ["project.page.removed", onPageRemoved],
  ["project.page.restored", onPageRestored],
  ["project.tool.added", onToolAdded],
  ["project.tool.moved", onToolMoved],
  ["project.tool.edited", onToolEdited],
  ["project.tool.removed", onToolRemoved],
  ["project.tool.restored", onToolRestored],
  ["project.page.merged", onPageMerged],
  ["project.page.unmerged", onPageUnmerged],
]);

function onCommented({ no, p, pl, isMe, draft, planning, onTeam }: ProjectCheck): Verdict {
  // A draft in planning is read by the others; the raiser of its case may still comment.
  if (draft && planning && !(onTeam || isMe(p.sponsorUserId) || p.followerUserIds.some(isMe) || p.authorUserIds.some(isMe))) return no("projects.permDraftCommentWho");
  return text(pl.text) ? OK : no("projects.permCommentText");
}

function onLeadAnswered({ no, p, pl, isMe, draft, planning, clock }: ProjectCheck): Verdict {
  if (!draft || !planning) return no("projects.permNotAllowed");
  if (p.leadState !== "pending") return no("projects.permLeadNotPending");
  if (pl.lapsed !== undefined && typeof pl.lapsed !== "boolean") return no("projects.permNotAllowed");
  // Nobody answered: only the clock writes that, and only as a decline.
  if (pl.lapsed) return clock && pl.take === false ? OK : no("projects.permLapsedClock");
  if (!isMe(p.leadUserId)) return no("projects.permLeadAnswerWho");
  if (typeof pl.take !== "boolean") return no("projects.permTakeOrDecline");
  if (pl.take) return OK;
  return text(pl.reason, 500) ? OK : no("projects.permDeclineWhy");
}

function onInvited({ state, no, p, pl, isLead, live, draft }: ProjectCheck): Verdict {
  if (!draft) return no("projects.permNotAllowed");
  if (!isLead) return no("projects.permInviteLead");
  if (!live) return no("projects.permClosed");
  if (typeof pl.userId !== "string" || pl.userId === "") return no("projects.permInviteWhom");
  if (!(INVITE_ROLES as readonly unknown[]).includes(pl.role)) return no("projects.permInviteRole");
  // Nobody is sponsor and co-lead at once: the sponsor may stop and hand over.
  if (pl.role === "colead" && (p.sponsorUserId === pl.userId || askedAs(p, pl.userId, "sponsor"))) return no("projects.permCoLeadSponsor");
  // A manager on the team is in charge already, and taking the role back would not change that.
  if (pl.role === "colead" && (state.managerUserIds ?? []).includes(pl.userId)) return no("projects.permCoLeadManager");
  if (pl.role === "sponsor" && (isCoLead(p, pl.userId) || askedAs(p, pl.userId, "colead"))) return no("projects.permCoLeadSponsor");
  return pl.userId === p.leadUserId ? no("projects.permInviteLeadSelf") : OK;
}

function onInviteAnswered({ no, p, pl, isManager, isMe, live, draft, clock }: ProjectCheck): Verdict {
  if (!draft) return no("projects.permNotAllowed");
  if (!live) return no("projects.permClosed");
  // The answer names the invitation: the person invited, once, while it is pending.
  const invite = typeof pl.inviteId === "string" ? p.invites.find((i) => i.id === pl.inviteId) : undefined;
  if (!invite) return no("projects.permNoInvite");
  if (invite.state !== "pending") return no("projects.permInviteDone");
  if (pl.userId !== undefined && pl.userId !== invite.userId) return no("projects.permInviteAnswerWho");
  if (pl.lapsed !== undefined && typeof pl.lapsed !== "boolean") return no("projects.permNotAllowed");
  if (pl.lapsed) return clock && pl.take === false ? OK : no("projects.permLapsedClock");
  if (!isMe(invite.userId)) return no("projects.permInviteAnswerWho");
  // Became manager after being asked: declining stays possible.
  if (pl.take === true && invite.role === "colead" && isManager) return no("projects.permCoLeadManager");
  // Asked before the other role was theirs: taking it is refused too.
  if (pl.take === true && invite.role === "colead" && p.sponsorUserId === invite.userId) return no("projects.permCoLeadSponsor");
  if (pl.take === true && invite.role === "sponsor" && (p.coLeadUserIds ?? []).includes(invite.userId)) return no("projects.permCoLeadSponsor");
  return typeof pl.take === "boolean" ? OK : no("projects.permTakeOrDecline");
}

function onTemplate({ no, p, pl, isLead, draft, planning, decider }: ProjectCheck): Verdict {
  if (!draft) return no("projects.permNotAllowed");
  if (!planning || p.startedDay !== null) return no("projects.permTemplateAfterStart");
  if (!(isLead || decider)) return no("projects.permDraftSetupWho");
  if (!templateExists(pl.key, pl.version)) return no("projects.permTemplateUnknown");
  return pl.title === undefined || text(pl.title, 200) ? OK : no("projects.permTemplateTitle");
}

function onRenamed({ no, p, pl, isLead, draft, planning, decider }: ProjectCheck): Verdict {
  if (!draft) return no("projects.permNotAllowed");
  if (!planning || p.startedDay !== null) return no("projects.permTemplateAfterStart");
  if (!(isLead || decider)) return no("projects.permDraftSetupWho");
  return text(pl.title, 200) ? OK : no("projects.permTemplateTitle");
}

function onGoal({ state, no, p, pl, isMe, isLead, live, draft, decider }: ProjectCheck): Verdict {
  if (!draft) return no("projects.permNotAllowed");
  if (!live) return no("projects.permClosed");
  if (!(isLead || decider || isMe(p.sponsorUserId))) return no("projects.permGoalWho");
  if (!lineOf(pl.goal, 3, 400)) return no("projects.permGoalText");
  if (!lineOf(pl.doneWhen, 3, 400)) return no("projects.permDoneWhenText");
  if (pl.doneBy !== undefined && !(typeof pl.doneBy === "number" && Number.isInteger(pl.doneBy) && pl.doneBy > state.day)) return no("projects.permDoneByDay");
  return pl.brief === undefined || (typeof pl.brief === "string" && pl.brief.length <= 1200) ? OK : no("projects.permBriefLong");
}

function onStartMoved({ state, no, p, pl, isManager, isLead, draft, planning, escalatedHolder }: ProjectCheck): Verdict {
  if (!draft || !planning) return no("projects.permNotAllowed");
  if (!(isManager || escalatedHolder)) {
    // The lead picks another start only before the day comes and within START_MOVE_DAYS of the yes, so it never puts off a late draft.
    if (!isLead || p.leadState !== "taken" || p.startDay === null || state.day > p.startDay || p.escalated !== null) return no("projects.permStartMovedWho");
    if (typeof pl.dueDay === "number" && pl.dueDay > p.openedDay + START_MOVE_DAYS) return no("projects.permStartMovedFar", { days: START_MOVE_DAYS });
  }
  if (!(typeof pl.dueDay === "number" && Number.isInteger(pl.dueDay) && pl.dueDay > state.day)) return no("projects.permStartMovedDay");
  return text(pl.why) ? OK : no("projects.permStartMovedWhy");
}

function onMember({ state, no, p, pl, isMe, isLead, live, coLead }: ProjectCheck): Verdict {
  if (pl.coLead !== undefined) {
    // Only ever taken back: it is given by an accepted invitation. By the lead, or by the co-lead who puts it down.
    if (!(isLead || isMe(pl.userId ?? null))) return no("projects.permLeadOnly");
    if (!live) return no("projects.permClosed");
    if (pl.coLead !== false || pl.on !== undefined || pl.unassign !== undefined) return no("projects.permNotAllowed");
    return isCoLead(p, pl.userId) ? OK : no("projects.permCoLeadNone");
  }
  if (!(isLead || coLead)) return no("projects.permLeadOnly");
  // Being on the team opens the idea: on a private or custom one only the lead adds people.
  if (!isLead && pl.on !== false && state.cases.some((c) => p.sources.includes(c.id) && hasClosedAudience(c))) return no("projects.permCoLeadClosed");
  // A co-lead takes off only who a co-lead added (nobody the lead put there, so no manager in charge), or leaves. With unassign, so the lead is told.
  if (!isLead && pl.on === false) {
    const added = (p.addedByCoLeadUserIds ?? []).includes(pl.userId ?? "") && !isCoLead(p, pl.userId) && pl.userId !== p.sponsorUserId;
    if (!(isMe(pl.userId ?? null) || added) || pl.unassign !== true) return no("projects.permCoLeadRemove");
  }
  return typeof pl.userId === "string" && pl.userId !== "" ? OK : no("projects.permMemberWhom");
}

function onHanded({ no, pl, live, escalatedHolder, answers }: ProjectCheck): Verdict {
  if (!(answers || escalatedHolder)) return no("projectMove.permSponsorOrLead");
  if (!live) return no("projects.permClosed");
  return typeof pl.toUserId === "string" && pl.toUserId !== "" ? OK : no("projects.permHandWhom");
}

function onBaseline({ no, p, pl, isLead, decider }: ProjectCheck): Verdict {
  if (!(isLead || decider)) return no("projects.permLeadOnly");
  if (p.status !== "planning") return no("projects.permBaselineBeforeStart");
  if (pl.none) return text(pl.why) ? OK : no("projects.permBaselineWhy");
  if (!text(pl.metric, 200) || typeof pl.value !== "number" || !Number.isFinite(pl.value)) return no("projects.permBaselineWhat");
  return pl.better === "up" || pl.better === "down" ? OK : no("projects.permBaselineBetter");
}

function onStarted({ state, no, p, isLead, draft }: ProjectCheck): Verdict {
  if (!isLead) return no("projects.permLeadOnly");
  if (p.status !== "planning") return no("projects.permAlreadyStarted");
  // A draft starts only once the lead has taken it, the goal is set and the baseline is taken.
  if (draft && p.leadState === "pending") return no("projects.permStartLeadPending");
  if (draft && !p.goal) return no("projects.permStartNeedsGoal");
  // Approvals: the draft waits for its run, and the requirements are recomputed now - a higher cost, a changed limit, a new rule
  // or a refused supplement leave a step unmet, and a rule that names a role or council that is gone cannot be met by anyone.
  if (p.waitsForApproval ?? false) return no("approvals.permStartWaits");
  const opener = state.cases.find((c) => c.decided?.answer === "yes" && c.decided.projectId === p.id);
  if (opener) {
    const { missing, broken } = unmetApprovals(opener, state);
    const first = broken[0];
    if (first) return no("approvals.approverMissing", { rule: first.id });
    if (missing.length > 0) {
      const names = missing.map((m) => stepLabel(m, state.approvals, state.approvals.roles).name).filter(Boolean).join(", ");
      const verdict = no("approvals.permStartNewApproval");
      return names && !verdict.ok ? { ok: false, error: `${verdict.error} ${names}` } : verdict;
    }
  }
  if (!p.baseline) return no("projects.permStartNeedsBaseline");
  // Where a reward is possible a number baseline waits for a second person first.
  return baselineNeedsConfirm(p, state.rules) ? no("projectResult.permStartNeedsConfirm") : OK;
}

function onStepAdded({ no, p, pl, live, onTeam }: ProjectCheck): Verdict {
  if (!onTeam) return no("projects.permStepTeamAdd");
  if (!live) return no("projects.permClosed");
  if (!isProjectId(pl.stepId) || p.steps.some((s) => s.id === pl.stepId)) return no("projects.permStepIdUnusable");
  if (pl.to !== undefined && !(typeof pl.to === "string" && STARTS.includes(pl.to))) return no("projects.permStepStart");
  if (pl.note !== undefined && (typeof pl.note !== "string" || pl.note.length > 2000)) return no("projects.permDetailsLong");
  if (pl.external != null && !jiraKeyFits(pl.external)) return no("projects.permLinkJiraKey");
  return text(pl.text, 500) ? OK : no("projects.permStepText");
}

function onStepChecklistOrComment({ ev, no, p, pl, isMe, live, onTeam }: ProjectCheck): Verdict {
  if (!(onTeam || (ev.type === "project.step.commented" && isMe(p.sponsorUserId)))) return no("projectSteps.permStepTeam");
  if (!live) return no("projectSteps.permClosed");
  const step = p.steps.find((s) => s.id === pl.stepId);
  if (!step) return no("projectSteps.permNoStep");
  if (ev.type === "project.step.commented") {
    if (!text(pl.text, 2000)) return no("projectSteps.permCommentText");
    return pl.replyTo == null || step.comments.some((c) => c.id === pl.replyTo) ? OK : no("projectSteps.permReply");
  }
  if (!isProjectId(pl.itemId) || !["add", "edit", "toggle", "remove"].includes(pl.op ?? "")) return no("projectSteps.permChecklistOp");
  const item = step.checklist.find((x) => x.id === pl.itemId);
  // An edit arriving after another person removed this item is an accepted no-op.
  if (pl.op !== "add" && !item) return OK;
  if (pl.op === "add" && item) return OK;
  if (pl.op === "add" && step.checklist.length >= 30) return no("projectSteps.permChecklistLimit");
  if ((pl.op === "add" || pl.op === "edit") && !text(pl.text, 200)) return no("projectSteps.permChecklistText");
  if ((pl.op === "toggle" && typeof pl.done !== "boolean") || (pl.done !== undefined && typeof pl.done !== "boolean")) return no("projectSteps.permChecklistDone");
  return OK;
}

function onStepMoved({ no, p, pl, isMe, isLead, coLead, onTeam, live }: ProjectCheck): Verdict {
  const step = p.steps.find((s) => s.id === pl.stepId);
  if (!step) return no("projects.permNoStep");
  // An unowned step is the team's: anyone on it may pick it up and move it. Seeing a project is not working on it (Kevin, 16 Nov 2026).
  if (!(isLead || coLead || isMe(step.ownerUserId ?? null) || ((step.ownerUserId ?? null) === null && onTeam))) return no("projects.permStepMoveOwner");
  if (!live) return no("projects.permClosed");
  if (pl.before != null && !p.steps.some((s) => s.id === pl.before)) return no("projects.permNoStepAbove");
  // A step goes to Blocked with its reason, whoever moves it.
  const column = pl.to;
  if (column === "blocked" && !text(pl.why, 400)) return no("projectMove.permBlockedWhy");
  if (column === "blocked" && pl.waitingOn !== undefined) {
    const w = pl.waitingOn;
    if (!w || !["person", "outside", "nobody"].includes(w.kind)) return no("projectSteps.permWaitingOn");
    if (w.kind === "person" && !isProjectId(w.userId)) return no("projectSteps.permWaitingPerson");
    if (w.kind === "outside" && !text(w.name, 80)) return no("projectSteps.permWaitingOutside");
  }
  return typeof pl.to === "string" && (STEP_COLUMNS as readonly string[]).includes(pl.to) ? OK : no("projects.permMoveWhere");
}

function onStepEdited({ no, p, pl, isMe, isLead, live, onTeam }: ProjectCheck): Verdict {
  const step = p.steps.find((s) => s.id === pl.stepId);
  if (!step) return no("projects.permNoStep");
  if (!onTeam) return no("projects.permStepTeamChange");
  if (!live) return no("projects.permClosed");
  if (pl.removed) return isLead || isMe(step.byUserId ?? null) ? OK : no("projects.permStepRemove");
  if (pl.text !== undefined && !text(pl.text, 500)) return no("projects.permStepText");
  if (pl.owner !== undefined && !(typeof pl.owner === "string" && pl.owner.length <= 120)) return no("projects.permStepOwnerWho");
  if (pl.ownerUserId !== undefined && pl.ownerUserId !== null && typeof pl.ownerUserId !== "string") return no("projects.permStepOwnerWho");
  if (pl.dueDay !== undefined && pl.dueDay !== null && !(typeof pl.dueDay === "number" && Number.isFinite(pl.dueDay))) return no("projects.permStepDue");
  if (pl.note !== undefined && (typeof pl.note !== "string" || pl.note.length > 2000)) return no("projects.permDetailsLong");
  if (pl.startDay !== undefined && pl.startDay !== null && !whole(pl.startDay)) return no("projectPlan.permStepStart");
  if (pl.milestoneId !== undefined && pl.milestoneId !== null && !p.milestones.some((m) => m.id === pl.milestoneId)) return no("projectPlan.permNoMilestone");
  return OK;
}

function onMilestone({ ev, no, p, pl, live, onTeam }: ProjectCheck): Verdict {
  if (!onTeam) return no("projectPlan.permMilestoneTeam");
  if (!live) return no("projectPlan.permClosed");
  const added = ev.type === "project.milestone.added";
  const current = p.milestones.find((m) => m.id === pl.milestoneId);
  if (added ? !isProjectId(pl.milestoneId) || current : !current) return no(added ? "projectPlan.permMilestoneIdUnusable" : "projectPlan.permNoMilestone");
  // The Jira link, its owner and a pending write are the sync's alone: a person can neither set nor clear them.
  if (pl.external !== undefined || pl.sync !== undefined) return no("projectJsy.permMilestoneExternal");
  if (!added && pl.removed) return OK;
  // An imported milestone is a read-only view of a Jira version: its fields change in Jira (its steps stay editable).
  if (!added && current?.external?.mode === "imported" && ["title", "startDay", "dueDay", "note", "shipped"].some((k) => pl[k as keyof typeof pl] !== undefined)) return no("projectJsy.permMilestoneImported");
  if ((added || pl.title !== undefined) && !text(pl.title, 80)) return no("projectPlan.permMilestoneTitle");
  if (pl.note !== undefined && (typeof pl.note !== "string" || pl.note.length > 1000)) return no("projectPlan.permMilestoneNote");
  if (pl.startDay !== undefined && pl.startDay !== null && !whole(pl.startDay)) return no("projectPlan.permMilestoneDates");
  if ((added || pl.dueDay !== undefined) && !whole(pl.dueDay)) return no("projectPlan.permMilestoneDates");
  if (!added && pl.shipped !== undefined && typeof pl.shipped !== "boolean") return no("projectPlan.permMilestoneShipped");
  const start = pl.startDay !== undefined ? pl.startDay : current?.startDay ?? null;
  const due = whole(pl.dueDay) ? pl.dueDay : current?.dueDay;
  return start !== null && due !== undefined && start > due ? no("projectPlan.permMilestoneDates") : OK;
}

function onFormSaved({ no, pl, live, onTeam }: ProjectCheck): Verdict {
  if (!onTeam) return no("projectRequests.permTeam");
  if (!live) return no("projectRequests.permClosed");
  if (!fitsEvent(pl)) return no("projectRequests.permEventTooLong");
  if (!isProjectId(pl.formId)) return no("projectRequests.permFormId");
  if (!text(pl.title, 80)) return no("projectRequests.permFormTitle");
  if (pl.intro !== undefined && (typeof pl.intro !== "string" || pl.intro.length > 1000)) return no("projectRequests.permFormIntro");
  if (typeof pl.shared !== "boolean") return no("projectRequests.permFormShared");
  const fields = pl.fields;
  if (!Array.isArray(fields) || fields.length < 1 || fields.length > 20) return no("projectRequests.permFormFields");
  const seen = new Set<string>();
  for (const x of fields) {
    if (x === null || typeof x !== "object" || !isProjectId(x.id) || seen.has(x.id)) return no("projectRequests.permFieldId");
    seen.add(x.id);
    if (!(FIELD_KINDS as readonly unknown[]).includes(x.kind)) return no("projectRequests.permFieldKind");
    if (!text(x.label, 200)) return no("projectRequests.permFieldLabel");
    if (typeof x.required !== "boolean") return no("projectRequests.permFieldRequired");
    if (x.kind === "choice" && !(Array.isArray(x.options) && x.options.length >= 2 && x.options.length <= 12 && x.options.every((o) => text(o, 80)))) return no("projectRequests.permFieldOptions");
  }
  return OK;
}

function onFormAnswered({ actor, no, p, pl, live }: ProjectCheck): Verdict {
  // Anyone signed in to the company may answer a shared form; the server takes who from the session. Nothing else of the project opens up.
  if (actor.userId === null || actor.userId === undefined) return no("projectRequests.permAnswerWho");
  if (!live) return no("projectRequests.permClosed");
  if (!fitsEvent(pl)) return no("projectRequests.permEventTooLong");
  const form = p.forms.find((x) => x.id === pl.formId);
  if (!form || !form.shared) return no("projectRequests.permNoForm");
  if (pl.formRev !== form.rev) return no("projectRequests.permFormChanged");
  if (!isProjectId(pl.requestId) || p.requests.some((x) => x.id === pl.requestId)) return no("projectRequests.permRequestId");
  const answers = pl.answers;
  if (answers === null || typeof answers !== "object" || Array.isArray(answers)) return no("projectRequests.permAnswerShape");
  if (Object.keys(answers).some((k) => !form.fields.some((f) => f.id === k))) return no("projectRequests.permAnswerUnknown");
  for (const f of form.fields) {
    const v = answers[f.id];
    if (v === undefined || (typeof v === "string" && v.trim() === "")) {
      if (f.required) return no("projectRequests.permAnswerRequired", { label: f.label });
      continue;
    }
    if (typeof v !== "string") return no("projectRequests.permAnswerShape");
    if (f.kind === "short" && v.length > 300) return no("projectRequests.permAnswerShort");
    if (f.kind === "long" && v.length > 4000) return no("projectRequests.permAnswerLong");
    if (f.kind === "choice" && !(f.options ?? []).includes(v)) return no("projectRequests.permAnswerChoice");
    if (f.kind === "date" && !/^-?\d{1,7}$/.test(v)) return no("projectRequests.permAnswerDate");
  }
  return OK;
}

function onRequest({ ev, no, p, pl, live, onTeam }: ProjectCheck): Verdict {
  if (!onTeam) return no("projectRequests.permTeam");
  if (!live) return no("projectRequests.permClosed");
  if (!fitsEvent(pl)) return no("projectRequests.permEventTooLong");
  const request = p.requests.find((x) => x.id === pl.requestId);
  if (!request) return no("projectRequests.permNoRequest");
  if (ev.type === "project.request.reopened") {
    if (request.state === "new") return no("projectRequests.permRequestIsNew");
    return request.state === "stepped" && untouchedStepOf(p, request) === null ? no("projectRequests.permRequestStepMoved") : OK;
  }
  if (request.state !== "new") return no("projectRequests.permRequestNotNew");
  if (ev.type === "project.request.declined") return text(pl.why, 400) ? OK : no("projectRequests.permDeclineWhy");
  const s = pl.step;
  if (s === null || typeof s !== "object") return no("projectRequests.permRequestStep");
  if (!isProjectId(s.stepId) || p.steps.some((x) => x.id === s.stepId)) return no("projects.permStepIdUnusable");
  if (!text(s.text, 500)) return no("projects.permStepText");
  if (typeof s.column !== "string" || !STARTS.includes(s.column)) return no("projects.permStepStart");
  if (s.note !== undefined && (typeof s.note !== "string" || s.note.length > 2000)) return no("projects.permDetailsLong");
  if (s.ownerUserId !== undefined && s.ownerUserId !== null && typeof s.ownerUserId !== "string") return no("projects.permStepOwnerWho");
  if (s.dueDay !== undefined && s.dueDay !== null && !(typeof s.dueDay === "number" && Number.isFinite(s.dueDay))) return no("projects.permStepDue");
  return OK;
}

function onLinked({ no, pl, isLead }: ProjectCheck): Verdict {
  if (!isLead) return no("projects.permLeadOnly");
  if (pl.url !== undefined && pl.url !== "" && !webUrl(pl.url)) return no("projects.permLinkHttp");
  if (!jiraKeyFits(pl)) return no("projects.permLinkJiraKey");
  return webUrl(pl.url) || text(pl.key, 100) ? OK : no("projects.permLinkNeeds");
}

function onSync({ no, pl, isLead, live }: ProjectCheck): Verdict {
  if (!isLead) return no("projects.permLeadOnly");
  if (!live) return no("projects.permClosed");
  if (!(SYNC_SYSTEMS as readonly unknown[]).includes(pl.system)) return no("projects.permSyncWhat", { systems: SYNC_SYSTEMS.join(", ") });
  return typeof pl.on === "boolean" ? OK : no("projects.permSyncOnOff");
}

function onDone({ no, p, pl, isLead }: ProjectCheck): Verdict {
  if (!isLead) return no("projects.permLeadOnly");
  if (p.status !== "running") return no("projects.permOnlyRunningDone");
  // Every step not in Done is finished or dropped on the Done sheet: each listed once, none unknown. A step that
  // appeared after the sheet loaded is missing from the list, so a stale payload is refused.
  const open = openStepsOf(p);
  const listed = pl.openSteps;
  if (listed === undefined && open.length === 0) return OK;
  if (!Array.isArray(listed)) return no("projectResult.permDoneOpenSteps");
  const ids = listed.map((x) => (x !== null && typeof x === "object" ? x.stepId : undefined));
  if (ids.length !== open.length || new Set(ids).size !== ids.length || !open.every((x) => ids.includes(x.id))) return no("projectResult.permDoneOpenSteps");
  for (const x of listed) {
    if (x.end !== "done" && x.end !== "dropped") return no("projectResult.permDoneOpenSteps");
    if (x.end === "dropped" && !text(x.why, DROP_WHY_MAX)) return no("projectResult.permDropWhy");
  }
  return OK;
}

function onMeasured({ state, no, p, pl, isLead }: ProjectCheck): Verdict {
  if (!isLead) return no("projects.permLeadOnly");
  const check = p.checks.find((c) => c.check === pl.check);
  if (!check) return no("projects.permNoCheck");
  const closed = whyCheckClosed(p, check, pl.measureEventId);
  if (closed !== null) return no(closed);
  if (state.day < check.opensDay) return no("projects.permCheckOpens");
  if (!(typeof pl.value === "number" && Number.isFinite(pl.value))) return no("projects.permMeasureNumber");
  // A string is an old-style typed source; an object must be valid and never a client-made system source.
  if (pl.source !== undefined && typeof pl.source !== "string") {
    if (!isMeasureSource(pl.source)) return no("projects.permMeasureSource");
    if (pl.source.kind === "system") return no("projects.permMeasureSystem");
  }
  if (pl.impact !== undefined && readImpact(pl.impact) === null) return no("projects.permMeasureImpact");
  return OK;
}

/**
 * Why no number may be entered on this check; null while one may. A check takes one number. When that was sent back it takes one more,
 * and an event that names a number (`named`) must name the one that was sent back.
 */
function whyCheckClosed(p: ReducedProject, check: CheckDue, named: string | undefined): MessageKey | null {
  const results = p.measures.filter((m) => m.check === check.check);
  const sentBack = results.find((m) => m.sentBack && !m.reentered);
  if (sentBack) return revisionMatches(named, sentBack.eventId) ? null : "projectResult.permReenterOnce";
  if (!check.measured) return null;
  return results.some((m) => m.reentered) ? "projectResult.permReenterOnce" : "projects.permCheckRecorded";
}

function onMeasureConfirmed(c: ProjectCheck): Verdict {
  const { no, p, pl, isMe } = c;
  const m = p.measures.find((x) => x.check === pl.check);
  if (!m || m.sourceKind === "system" || !waitsForSecondPerson(m, pl.measureEventId)) return no("projects.permNothingToConfirm");
  if (isMe(p.leadUserId) || isMe(m.byUserId)) return no("projects.permConfirmSecondPerson");
  return mayConfirmResult(c, m) ? OK : no("projects.permConfirmWho");
}

function onMeasureQuestioned(c: ProjectCheck): Verdict {
  // Sending a typed result back: by someone who may confirm it, at most twice, never a result a manager alone confirms.
  const { no, p, pl } = c;
  const m = p.measures.find((x) => x.check === pl.check);
  if (!m || m.sourceKind !== "typed" || !waitsForSecondPerson(m, pl.measureEventId)) return no("projectResult.permQuestionNothing");
  if (m.managerOnly) return no("projectResult.permManagerOnly");
  if (m.questions.length >= 2) return no("projectResult.permQuestionTwice");
  if (!text(pl.why, QUESTION_WHY_MAX)) return no("projectResult.permQuestionWhy");
  return mayConfirmResult(c, m) ? OK : no("projectResult.permQuestionWho");
}

/**
 * Does this result still wait for a second person? Not once it is confirmed, and not while it is sent back: then it waits for the lead.
 * An event that names the number it saw (`named`) never confirms or sends back another one that replaced it since.
 */
const waitsForSecondPerson = (m: Measure, named: string | undefined): boolean => !m.confirmed && !m.sentBack && revisionMatches(named, m.eventId);

/** May this person confirm this result (confirm.ts)? A stopped project waits for nobody (unconfirmedOf), but its number can still be confirmed. */
function mayConfirmResult({ actor, state, p, isManager, uid }: ProjectCheck, m: Measure): boolean {
  const waiting = unconfirmedOf(p).find((x) => x.check === m.check) ?? { check: m.check, measure: m, dueDay: m.day, upSeatId: null };
  return mayConfirm(p, waiting, { userId: uid, manager: isManager, me: actor.me }, deputyRoleOf(p, state), state.seats);
}

/** The deputy role of the project's route; null without one. */
const deputyRoleOf = (p: ReducedProject, state: State): string | null => state.routes.find((r) => r.id === p.routeId)?.deputyRoleId ?? null;

function onBaselineConfirmed({ state, no, p, pl, isManager, isMe, live, sponsor, holds }: ProjectCheck): Verdict {
  // A second person confirms the baseline number before the start: the accepted sponsor or the route's deputy, a manager when neither exists.
  const b = p.baseline;
  if (b === null || b.none || b.confirmed || p.status !== "planning" || !live || !revisionMatches(pl.baselineEventId, b.eventId)) return no("projectResult.permBaselineNothing");
  const typedBy = b.byUserId ?? null;
  if (isMe(p.leadUserId) || isMe(typedBy)) return no("projectResult.permBaselineConfirmWho");
  const deputyRoleId = deputyRoleOf(p, state);
  if (sponsor || holds(deputyRoleId)) return OK;
  // A deputy desk counts as empty when each of its holders is the lead or who typed the baseline: none of them may confirm.
  const deputyCould = deputyRoleId !== null
    && seatsOfRole(state.seats, deputyRoleId).some((x) => x.userId !== null && x.userId !== p.leadUserId && x.userId !== typedBy);
  // An accepted sponsor who leads the project counts as none.
  const sponsorCould = p.sponsorUserId !== null && p.sponsorUserId !== p.leadUserId;
  return isManager && !sponsorCould && !deputyCould ? OK : no("projectResult.permBaselineConfirmWho");
}

function onHelpAsked({ no, p, pl, onTeam }: ProjectCheck): Verdict {
  // The lead or a member asks the sponsor for help on a step that is still open.
  if (!onTeam) return no("projectResult.permHelpTeam");
  if (p.status !== "running") return no("projectResult.permRunningOnly");
  const step = p.steps.find((x) => x.id === pl.stepId);
  if (!step || step.column === "done" || step.dropped) return no("projectResult.permHelpStep");
  return text(pl.text, HELP_TEXT_MAX) ? OK : no("projectResult.permHelpText");
}

function onRewarded({ no, p, isManager }: ProjectCheck): Verdict {
  if (!isManager) return no("projects.permRewardManager");
  return p.rewardDue ? OK : no("projects.permNoRewardDue");
}

function onClaimed({ no, p, isMe }: ProjectCheck): Verdict {
  if (!p.authorUserIds.some(isMe)) return no("projects.permClaimAuthor");
  return p.reward && !p.claimed ? OK : no("projects.permNoRewardToClaim");
}

function onStopped({ no, pl, live, escalatedHolder, answers }: ProjectCheck): Verdict {
  if (!(answers || escalatedHolder)) return no("projectMove.permSponsorOrLead");
  if (!live) return no("projects.permAlreadyClosed");
  return text(pl.why) ? OK : no("projects.permStopWhy");
}

function onDonebyMoved({ state, no, p, pl, isMe, managerInCharge, sponsor, upSeat }: ProjectCheck): Verdict {
  // The lead once; the sponsor, a stalled seat's holder and a manager in charge of it whenever.
  const lead = isMe(p.leadUserId);
  const mayAnytime = sponsor || upSeat || managerInCharge;
  if (!(mayAnytime || lead)) return no("projectMove.permSponsorOrLead");
  if (p.status !== "running") return no("projectMove.permRunningOnly");
  if (!whole(pl.doneBy) || pl.doneBy <= state.day) return no("projectMove.permDoneByDay");
  if (!text(pl.why, 400)) return no("projectMove.permWhy");
  return mayAnytime || !p.doneByMoves.some((m) => m.byLead) ? OK : no("projectMove.permDoneByOnce");
}

function onPaused({ state, no, p, pl, isLead, coLead, paused }: ProjectCheck): Verdict {
  if (!(isLead || coLead)) return no("projectMove.permSponsorOrLead");
  if (p.status !== "running") return no("projectMove.permRunningOnly");
  if (paused) return no("projectMove.permPaused");
  if (!whole(pl.untilDay) || pl.untilDay <= state.day || pl.untilDay > state.day + PAUSE_MAX_DAYS) return no("projectMove.permPauseDays");
  return text(pl.why, 400) ? OK : no("projectMove.permWhy");
}

function onResumed({ no, isLead, coLead, sponsor, paused }: ProjectCheck): Verdict {
  if (!(isLead || coLead || sponsor)) return no("projectMove.permSponsorOrLead");
  return paused ? OK : no("projectMove.permNotPaused");
}

function onHowwework({ no, p, pl, isLead }: ProjectCheck): Verdict {
  if (!isLead) return no("projectMove.permSponsorOrLead");
  if (!(p.status === "planning" || p.status === "running")) return no("projectMove.permRunningOnly");
  if (!whole(pl.checkInWeekday) || pl.checkInWeekday < 1 || pl.checkInWeekday > 5) return no("projectMove.permCheckInDay");
  return pl.note === undefined || (typeof pl.note === "string" && pl.note.length <= 400) ? OK : no("projectMove.permHowNote");
}

function onUpdate({ state, no, p, pl, isLead, live, sponsor }: ProjectCheck): Verdict {
  // The lead, a manager in charge of it or the accepted sponsor. Nothing in the payload, an AI draft flag included, grants a right.
  if (!(isLead || sponsor)) return no("projectMove.permSponsorOrLead");
  if (!live || p.startedDay === null) return no("projectMove.permRunningOnly");
  if (!text(pl.text, 4000)) return no("projectMove.permUpdateText");
  // The week is the project's due check-in day in the company calendar, nothing else: not an old week, not a future one,
  // none before the start. Sending it again for the same week is a revision of that update, not another weekly send.
  return pl.week !== undefined && pl.week === dueCheckInDay(p, state) ? OK : no("projectMove.permUpdateWeek");
}

function onLeadChanged({ actor, state, no, p, pl, isManager, uid, live }: ProjectCheck): Verdict {
  // A new lead is named only while there is none, by whom mayNameLead says.
  if (p.leadVacatedDay === null) return no("projectMove.permLeadPresent");
  if (!live) return no("projects.permClosed");
  if (!mayNameLead(p, state.routes.find((r) => r.id === p.routeId), { userId: uid, me: actor.me, manager: isManager })) return no("projectMove.permNameLead");
  return typeof pl.toUserId === "string" && pl.toUserId !== "" ? OK : no("projectMove.permLeadTarget");
}

function onLeadVacated({ no }: ProjectCheck): Verdict {
  // Only the leaver path writes it, on the server.
  return no("projectMove.permSystemOnly");
}

/** Each project event and the rule that says who may append it; any other project.* event is refused. */
const PROJECT_RULES = new Map<string, ProjectRule>([
  ["project.page.added", onPageOrTool],
  ["project.page.edited", onPageOrTool],
  ["project.page.moved", onPageOrTool],
  ["project.page.removed", onPageOrTool],
  ["project.page.restored", onPageOrTool],
  ["project.tool.added", onPageOrTool],
  ["project.tool.moved", onPageOrTool],
  ["project.tool.edited", onPageOrTool],
  ["project.tool.removed", onPageOrTool],
  ["project.tool.restored", onPageOrTool],
  ["project.page.merged", onPageOrTool],
  ["project.page.unmerged", onPageOrTool],
  ["project.commented", onCommented],
  ["project.lead.answered", onLeadAnswered],
  ["project.invited", onInvited],
  ["project.invite.answered", onInviteAnswered],
  ["project.template", onTemplate],
  ["project.renamed", onRenamed],
  ["project.goal", onGoal],
  ["project.start.moved", onStartMoved],
  ["project.member", onMember],
  ["project.handed", onHanded],
  ["project.baseline", onBaseline],
  ["project.started", onStarted],
  ["project.step.added", onStepAdded],
  ["project.step.checklist", onStepChecklistOrComment],
  ["project.step.commented", onStepChecklistOrComment],
  ["project.step.moved", onStepMoved],
  ["project.step.edited", onStepEdited],
  ["project.milestone.added", onMilestone],
  ["project.milestone.edited", onMilestone],
  ["project.form.saved", onFormSaved],
  ["project.form.answered", onFormAnswered],
  ["project.request.stepped", onRequest],
  ["project.request.declined", onRequest],
  ["project.request.reopened", onRequest],
  ["project.linked", onLinked],
  ["project.sync", onSync],
  ["project.done", onDone],
  ["project.measured", onMeasured],
  ["project.measure.confirmed", onMeasureConfirmed],
  ["project.measure.questioned", onMeasureQuestioned],
  ["project.baseline.confirmed", onBaselineConfirmed],
  ["project.help.asked", onHelpAsked],
  ["project.rewarded", onRewarded],
  ["project.claimed", onClaimed],
  ["project.stopped", onStopped],
  ["project.doneby.moved", onDonebyMoved],
  ["project.paused", onPaused],
  ["project.resumed", onResumed],
  ["project.howwework", onHowwework],
  ["project.update", onUpdate],
  ["project.lead.changed", onLeadChanged],
  ["project.lead.vacated", onLeadVacated],
]);
