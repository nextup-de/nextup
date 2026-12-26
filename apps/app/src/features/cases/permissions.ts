// Who may append which event. The server's copy of the rules the UI already follows: a button
// that is hidden in the browser is only a courtesy, appendEventAction runs this before it writes.
//
// Pure: state in, verdict out. The caller reduces the company's log first, so "is this your case"
// is answered against the same state everybody sees.
import { isOwnIdea, mayCost, mayMoveToDesk, mayResendApproval, mayReview, unmetApprovals, validCost, yesNeedsApproval } from "@/features/approvals/rights";
import { returnedRun } from "@/features/approvals/steps";
import { NOBODY, type Actor as IdentityActor, type Me } from "@/features/auth/identity";
import { isProjectId, mayAppendProject } from "@/features/projects/permissions";
import { isClockReason } from "@/features/clock/actor";
import { mayLink, mayMerge } from "./links";
import type { EventPayload } from "./events";
import type { State } from "./reducer";
import { onDeskOf } from "./selectors";
import { approvalRoom, missingRuleApprovals, onStepsWay } from "./rule-steps";
import {
  APPROVAL_STEPS_MAX, STEP_KINDS, STEP_TEXT_MAX, STEP_TITLE_MAX, stepAnswerer, stepRound, TRIAL_MAX_DAYS, TRIAL_RESULT_MAX, yesBlockedBy,
  type CaseStep, type StepKind,
} from "./steps";
import { COST_EUR_MAX } from "@/features/approvals/types";
import { canOpen, unitsOf, type VisCtx } from "./visibility";
import { createT, DEFAULT_LOCALE, type Locale, type MessageKey, type T } from "@/i18n";
import {
  APPEAL_TEXT_MAX, APPEAL_TEXT_MIN, appealOpen, CHANGE_IF_MAX, mayAnswerAppeal, NO_CATEGORIES, NOT_NOW_MAX_IN_ROW, PASS_LIMIT, PASS_REASON_MIN, passDueDay,
  REASON_MAX, REVISIT_MAX_AHEAD, revisitAllowed, revisitRequired,
} from "./no";

// The identity Actor (features/auth/identity.ts). `userId` and `me` are optional so a caller that has only a
// name and a handle keeps compiling; without them the actor is nobody and holds no desk.
export type Actor = Pick<IdentityActor, "role" | "name" | "handle"> & Partial<Pick<IdentityActor, "userId" | "me">>;
export type Verdict = { ok: true } | { ok: false; error: string };

const OK: Verdict = { ok: true };
const no = (t: T, key: MessageKey, params?: Record<string, string | number>): Verdict => ({ ok: false, error: t(key, params) });

/** The discussion's last day has passed: nothing is added to it any more. */
const afterLastDay = (c: State["cases"][number], state: State): boolean =>
  c.status === "discussion" && c.discussion !== null && c.discussion.lastDay > 0 && state.day > c.discussion.lastDay;

/** Events on a case that only the person holding it (or a manager) may send. */
const DESK_EVENTS = new Set(["case.read", "case.decided", "case.handed", "case.asked"]);
/** Anyone who may open the case may add these to it. */
const OPEN_CASE_EVENTS = new Set(["case.affected", "case.unaffected", "case.commented", "case.followed", "case.unfollowed", "case.chat.seen"]);
/** Does this event need `access`, the part of the visibility rule that is not in the state? A merge and a link name a second case the person must be able to open. */
export const needsCaseAccess = (type: string): boolean => OPEN_CASE_EVENTS.has(type) || type === "case.merged" || type === "case.linked";
const OPEN_IDEA_EVENTS = new Set(["idea.cosigned", "idea.uncosigned", "idea.asked"]);
/**
 * What a review holder does to a raise while its review is pending: each needs the review right and is never done to one's own idea.
 * A case.decided with a no belongs to them too; mayAppend adds it, because it depends on the answer.
 */
const REVIEW_ACTIONS = new Set(["case.reviewed", "case.asked", "case.merged", "case.linked", "case.override", "case.handed"]);

export function mayAppend(
  actor: Actor,
  ev: { type: string; target: string | null; payload: Readonly<Record<string, unknown>> },
  state: State,
  locale: Locale = DEFAULT_LOCALE,
  access: Pick<VisCtx, "roles" | "members"> = { roles: [] },
): Verdict {
  const t = createT(locale);
  const isManager = actor.role === "manager";
  const kase = ev.target ? state.cases.find((c) => c.id === ev.target) : undefined;
  const idea = ev.target ? state.ideas.find((i) => i.id === ev.target) : undefined;
  const me = actor.me ?? NOBODY;
  const userId = actor.userId ?? me.userId;
  const onMyDesk = (c: State["cases"][number]) => onDeskOf(c, me);
  const isRaiser = (c: State["cases"][number]) => c.fromUserId !== null && c.fromUserId === userId;

  // A merged case is closed: nobody adds to it. The clock writes without mayAppend; this is every person's event.
  if (kase && kase.status === "merged" && ev.type.startsWith("case.") && ev.type !== "case.raised") return no(t, "cases.permMerged");

  // While a raise is in review, every review action needs the review right and is refused for the raiser's own idea, managers included.
  // The server checks it on each write, not only when it places the raise. Outside a review the rules below hold.
  const who: Actor = { ...actor, userId };
  // A case in approval is decided by its approvals only: nobody writes a decision on it, whoever they are.
  if (kase?.status === "approval" && ev.type === "case.decided") return no(t, "approvals.permNotProvisional");
  if (kase && kase.review?.state === "pending" && (REVIEW_ACTIONS.has(ev.type) || (ev.type === "case.decided" && ev.payload.answer === "no"))) {
    if (isOwnIdea(who, kase)) return no(t, "approvals.permSelfReview");
    if (!(ev.type === "case.override" ? mayMoveToDesk(who, kase, state) : mayReview(who, kase, state))) return no(t, "approvals.permReviewOnly");
  }
  return (CASE_RULES.find(([applies]) => applies(ev.type))?.[1] ?? notAllowed)({ actor, ev, state, locale, access, t, isManager, kase, idea, me, userId, onMyDesk, isRaiser, who });
}

type Ask = { type: string; target: string | null; payload: Readonly<Record<string, unknown>> };

/** An event of a person on a case that is already there; case.raised makes one. */
export const onExistingCase = (type: string): boolean => type.startsWith("case.") && type !== "case.raised";

/**
 * Is there no such case for this person: none with this id, or one they may not open (visibility.ts) and have no task on? The tasks that come
 * without the case itself: the review seat while the review is pending, the review, triage and fallback roles that move a raise to its desk, the
 * desk a second look went to, the person a step asks, and whoever stopped the project and sends its idea back. Being a manager is none of them.
 */
export function closedTo(actor: Actor, ev: Ask, state: State, access: Pick<VisCtx, "roles" | "members"> = { roles: [] }): boolean {
  if (!onExistingCase(ev.type)) return false;
  const kase = state.cases.find((c) => c.id === ev.target);
  if (!kase) return true;
  const me = { ...(actor.me ?? NOBODY), userId: actor.userId ?? actor.me?.userId ?? null };
  if (canOpen(kase, { me, role: actor.role, unitIds: unitsOf(me, access) }, { seats: state.seats, projects: state.projects, ...access })) return false;
  // Asked as somebody who is not a manager: only the seat, the role or the name counts.
  const who: Actor = { ...actor, userId: me.userId, role: "member" };
  switch (ev.type) {
    case "case.override": return !mayMoveToDesk(who, kase, state);
    case "case.appeal.decided": return !mayAnswerAppeal(kase, me, false, state.seats);
    case "case.step.answered": return me.userId === null || !kase.steps.some((s) => s.id === ev.payload.stepId && stepAnswerer(s) === me.userId);
    case "case.reopened": {
      const stop = state.projects.find((p) => p.id === kase.decided?.projectId)?.history.findLast((e) => e.type === "project.stopped");
      return me.userId === null || stop?.actorUserId !== me.userId;
    }
    default: return !((REVIEW_ACTIONS.has(ev.type) || ev.type === "case.decided" || ev.type === "case.costed") && mayReview(who, kase, state));
  }
}

/**
 * May this person write this event: what the server asks before every write. First the case itself, managers included, and with the same answer
 * as for no such case, so a refusal never says that a private one exists; then the rule of the event (mayAppend).
 */
export function mayWrite(actor: Actor, ev: Ask, state: State, locale: Locale = DEFAULT_LOCALE, access?: Pick<VisCtx, "roles" | "members">): Verdict {
  return closedTo(actor, ev, state, access) ? no(createT(locale), "cases.permNoCase") : mayAppend(actor, ev, state, locale, access);
}

/** What every case rule asks: the event, its case or idea and who the actor is, worked out once per event. */
type CaseCheck = {
  actor: Actor; ev: { type: string; target: string | null; payload: Readonly<Record<string, unknown>> }; state: State;
  locale: Locale; access: Pick<VisCtx, "roles" | "members">; t: T; isManager: boolean; kase: State["cases"][number] | undefined;
  idea: State["ideas"][number] | undefined; me: Me; userId: string | null;
  onMyDesk: (c: State["cases"][number]) => boolean; isRaiser: (c: State["cases"][number]) => boolean; who: Actor;
};
type CaseRule = (c: CaseCheck) => Verdict;

const notAllowed: CaseRule = ({ t }) => no(t, "cases.permNotAllowed");

function onCaseRaised({ ev, t, kase, idea }: CaseCheck): Verdict {
  // A second case.raised on an existing id would rebuild that case and drop its history.
  if (!ev.target) return no(t, "cases.permNeedsId");
  return kase || idea ? no(t, "cases.permCaseExists") : OK;
}

function onDeskEvent({ ev, state, t, isManager, kase, me, userId, onMyDesk }: CaseCheck): Verdict {
  if (!kase) return no(t, "cases.permNoCase");
  if (!(isManager || onMyDesk(kase))) return no(t, "cases.permDeskOnly");
  if (ev.type === "case.handed") {
    const seat = (ev.payload as EventPayload).toRoleHolderId;
    if (typeof seat !== "string" || !state.seats.some((s) => s.id === seat)) return no(t, "cases.permHandSeat");
    // "deadline", "escalation" and "vacant" are the clock's reasons, and the clock never comes through here: from a person they are forged.
    if (isClockReason(ev.payload.why)) return no(t, "cases.permHandReason");
    const pass = mayPass(ev.payload as EventPayload, kase, state, t, me, isManager);
    if (!pass.ok) return pass;
  }
  // A question on a decided case would put it back to "asked" and hide the decision.
  if (ev.type === "case.asked" && kase.decided) return no(t, "cases.permAlreadyDecided");
  return ev.type === "case.decided" ? mayDecide(ev.payload as EventPayload, kase, state, t, userId) : OK;
}

// The discussion stage (docs/plans/2026-10-15_idea-to-project.md).
function onCaseDiscussion({ t, isManager, kase, onMyDesk }: CaseCheck): Verdict {
  if (!kase) return no(t, "cases.permNoCase");
  if (!(isManager || onMyDesk(kase))) return no(t, "cases.permDeskDiscussion");
  if (kase.review?.state === "pending") return no(t, "approvals.permReviewNoYes"); // the review seat forwards it to its desk first
  return kase.status === "open" ? OK : no(t, "cases.permOpenForDiscussion");
}

function onInvitedOrCheckin({ ev, state, t, isManager, kase, onMyDesk }: CaseCheck): Verdict {
  if (!kase) return no(t, "cases.permNoCase");
  if (!(isManager || onMyDesk(kase))) return no(t, "cases.permDeskOnly");
  if (kase.status !== "discussion" || !kase.discussion || kase.discussion.ready) return no(t, "cases.permNotInDiscussion");
  if (afterLastDay(kase, state)) return no(t, "cases.permLastDay");
  if (ev.type === "case.invited") return Array.isArray(ev.payload.invited) && ev.payload.invited.length > 0 ? OK : no(t, "cases.permInviteWhom");
  // The last allowed round ends in a decision; going on needs a manager.
  const lastRound = kase.discussion.rounds.length + 1 >= state.rules.discussMaxRounds;
  return ev.payload.next === "round" && lastRound && !isManager ? no(t, "cases.permLastRound") : OK;
}

function onCaseWithdrawn({ ev, t, kase, isRaiser }: CaseCheck): Verdict {
  // Only the raiser takes an idea back, and only while nobody has decided; one optional line why. After a yes only the project stops.
  if (!kase) return no(t, "cases.permNoCase");
  if (!isRaiser(kase)) return no(t, "cases.permWithdrawOwner");
  // An idea an approver's no returned to its raiser is theirs again: they may take it back too.
  if (kase.decided || kase.withdrawn || (kase.status !== "open" && kase.status !== "discussion" && kase.status !== "asked" && returnedRun(kase) === null)) return no(t, "cases.permIdeaDecided");
  const note = ev.payload.note;
  return note === undefined || (typeof note === "string" && note.length <= 500) ? OK : no(t, "cases.permWithdrawNote");
}

function onCaseRevised({ ev, state, t, kase, userId, isRaiser }: CaseCheck): Verdict {
  // Who writes the idea's next version (Kevin, 16 Nov 2026): while it is open, the person who raised it; after its yes,
  // the lead of the project it became, who answers for carrying it out, and the person who raised it until the project is
  // done or stopped (rights PR, 25 Nov 2026). A no or a withdrawal freezes it; nobody else
  // writes it, whatever they may open.
  if (!kase) return no(t, "cases.permNoCase");
  if (kase.withdrawn) return no(t, "cases.permIdeaDecided");
  // A no is not final (30 Nov 2026): the raiser changes the idea to send it again.
  if (kase.decided?.answer === "no") {
    if (!isRaiser(kase)) return no(t, "cases.permReviseOwner");
  } else if (kase.decided) {
    const project = state.projects.find((p) => p.sources.includes(kase.id));
    const raiser = isRaiser(kase) && (project?.status === "planning" || project?.status === "running");
    if (userId === null || !(project?.leadUserId === userId || raiser)) return no(t, "cases.permReviseLead");
  } else if (!isRaiser(kase)) return no(t, "cases.permReviseOwner");
  if (afterLastDay(kase, state)) return no(t, "cases.permLastDay");
  return typeof ev.payload.body === "string" && ev.payload.body.trim() ? OK : no(t, "cases.permReviseText");
}

function onProjectEvent({ actor, ev, state, locale }: CaseCheck): Verdict {
  return mayAppendProject(actor, { type: ev.type, target: ev.target, payload: ev.payload as EventPayload }, state, locale);
}

function onCaseAnswered({ t, kase, isRaiser }: CaseCheck): Verdict {
  if (!kase) return no(t, "cases.permNoCase");
  return isRaiser(kase) ? OK : no(t, "cases.permAnswerOwner");
}

function onCaseOverride({ ev, state, t, isManager, kase, who }: CaseCheck): Verdict {
  if (!kase) return no(t, "cases.permNoCase");
  // Move to a desk: managers, and the holders of the review, triage and fallback roles on a case without a route or in review;
  // never on one's own idea. An open or asked case, to a route the company has.
  if (!mayMoveToDesk(who, kase, state)) {
    if (isOwnIdea(who, kase)) return no(t, "approvals.permSelfReview");
    return no(t, isManager ? "cases.permOverrideOpen" : "cases.permOverrideManager");
  }
  return typeof ev.payload.chosen === "string" && state.routes.some((r) => r.id === ev.payload.chosen) ? OK : no(t, "cases.permOverrideRoute");
}

function onCaseReviewed({ ev, state, t, kase }: CaseCheck): Verdict {
  // The review seat sends the raise on to its desk. Send-back is a case.asked; the clock's own forward does not come through here.
  if (!kase) return no(t, "cases.permNoCase");
  if (kase.review?.state !== "pending") return no(t, "approvals.permReviewOnly");
  if (ev.payload.outcome !== "forward" || Object.keys(ev.payload).includes("auto")) return no(t, "approvals.permReviewOnly");
  const route = ev.payload.routeId;
  return route === undefined || (typeof route === "string" && state.routes.some((r) => r.id === route)) ? OK : no(t, "cases.permOverrideRoute");
}

function onCaseCosted({ ev, state, t, kase, who }: CaseCheck): Verdict {
  // The cost estimate: a whole number of euros in range, written by the desk, the review seat, the lead and managers.
  if (!kase) return no(t, "cases.permNoCase");
  if (kase.review?.state === "pending" && isOwnIdea(who, kase)) return no(t, "approvals.permSelfReview");
  if (!validCost(ev.payload.eur, ev.payload.basis ?? "")) return no(t, "approvals.permCostRange");
  return mayCost(who, kase, state) ? OK : no(t, "approvals.permCostRights");
}

function onCaseProvisional({ ev, state, t, isManager, kase, userId, onMyDesk, who }: CaseCheck): Verdict {
  // 'Yes, if approved': the rights of a yes, not while the raise is in review; a supplement asks for the approvals a decided case still lacks.
  if (!kase) return no(t, "cases.permNoCase");
  // Send again: only the raiser, only an idea an approver's no returned to them.
  if (ev.payload.resend === true) return mayResendApproval(who, kase) ? OK : no(t, returnedRun(kase) === null ? "approvals.permNotReturned" : "approvals.permResendRaiser");
  if (ev.payload.supplement === true) {
    const project = state.projects.find((p) => p.id === kase.decided?.projectId);
    if (kase.decided?.answer !== "yes" || !project || project.startedDay !== null || project.status === "stopped" || project.status === "recognised") return no(t, "approvals.permNotProvisional");
    if (!(userId !== null && (project.leadUserId === userId || kase.decided.byUserId === userId))) return no(t, "cases.permDeskOnly");
    if (kase.approvals !== null && !kase.approvals.done) return no(t, "approvals.permNotProvisional"); // a run is active already
    return unmetApprovals(kase, state).missing.length > 0 ? OK : no(t, "approvals.permNotProvisional");
  }
  if (!(isManager || onMyDesk(kase))) return no(t, "cases.permDeskOnly");
  if (kase.review?.state === "pending") return no(t, "approvals.permReviewNoYes");
  if (kase.status === "approval") return no(t, "cases.permAlreadyDecided");
  // New ideas do not start the old approval run (30 Nov 2026): their approvals are steps before the yes. Old runs keep send-again and supplement above.
  if (onStepsWay(kase)) return no(t, "approvals.permStepsWay");
  return mayDecide({ ...(ev.payload as EventPayload), answer: "yes" }, kase, state, t, userId, true);
}

function onCaseStep({ ev, state, t, isManager, kase, userId, onMyDesk }: CaseCheck): Verdict {
  if (!kase) return no(t, "cases.permNoCase");
  return mayStep(ev.type, ev.payload as EventPayload, kase, state, t, userId, isManager || onMyDesk(kase));
}

function onMergedOrLinked({ ev, state, t, isManager, kase, me, userId, onMyDesk }: CaseCheck): Verdict {
  // A duplicate is closed into another case, or two cases are marked as related: the desk's holders, the escalated role and
  // managers. The other case comes from the state; the server adds it only when the person may open it (append/case.ts), so a case
  // that is private to them, foreign or unknown is the same missing case here.
  if (!kase) return no(t, "cases.permNoCase");
  if (!(isManager || onMyDesk(kase))) return no(t, "cases.permDeskOnly");
  const other = ev.payload[ev.type === "case.merged" ? "into" : "to"];
  const target = typeof other === "string" ? state.cases.find((c) => c.id === other) ?? null : null;
  const who = { ...me, userId };
  if (ev.type === "case.merged") {
    if (ev.payload.note !== undefined && typeof ev.payload.note !== "string") return no(t, "cases.permMergeNote");
    return mayMerge(kase, target, who, isManager) ? OK : no(t, "cases.permMerge");
  }
  return mayLink(kase, target, who, isManager) ? OK : no(t, "cases.permLink");
}

function onCaseAppealed({ ev, state, t, kase, isRaiser }: CaseCheck): Verdict {
  // The second look: the raiser, once, within appeal_days of the latest no.
  if (!kase) return no(t, "cases.permNoCase");
  if (!isRaiser(kase)) return no(t, "cases.permAppealWho");
  if (kase.appeal !== null) return no(t, "cases.permAppealOnce");
  if (kase.decided?.answer !== "no" || !appealOpen(kase, state.day, state.rules.appealDays)) return no(t, "cases.permAppealClosed", { n: state.rules.appealDays });
  const text = typeof ev.payload.text === "string" ? ev.payload.text.trim() : "";
  return text.length >= APPEAL_TEXT_MIN && text.length <= APPEAL_TEXT_MAX ? OK : no(t, "cases.permAppealText", { min: APPEAL_TEXT_MIN, max: APPEAL_TEXT_MAX });
}

function onCaseAppealDecided({ ev, state, t, isManager, kase, me, userId }: CaseCheck): Verdict {
  if (!kase) return no(t, "cases.permNoCase");
  if (kase.appeal === null || kase.appeal.decided !== null) return no(t, "cases.permAppealNone");
  // Only the desk the second look went to, the seat a later escalation names, or a manager: never the person who said no.
  if (!mayAnswerAppeal(kase, { ...me, userId }, isManager, state.seats)) return no(t, "cases.permAppealAnswerWho");
  if (typeof ev.payload.uphold !== "boolean") return no(t, "cases.permAppealUphold");
  const reason = typeof ev.payload.reason === "string" ? ev.payload.reason.trim() : "";
  return reason.length >= state.rules.noReasonMin && reason.length <= REASON_MAX ? OK : no(t, "cases.permNoReasonShort", { n: state.rules.noReasonMin });
}

function onCaseReopened({ ev, state, t, isManager, kase, userId, isRaiser }: CaseCheck): Verdict {
  // A no that comes back on its date is the clock's (it writes without mayAppend); a person only sends a stopped project's idea back.
  if (!kase) return no(t, "cases.permNoCase");
  // A rejected idea goes back to its raiser, who may change it and send it again for a new judgement (30 Nov 2026). Not while a second look is open.
  if (ev.payload.why === "resent") {
    if (!isRaiser(kase)) return no(t, "cases.permResendRaiser");
    if (kase.status !== "decided" || kase.decided?.answer !== "no" || (kase.appeal !== null && kase.appeal.decided === null)) return no(t, "cases.permResendNotRejected");
    return OK;
  }
  if (ev.payload.why !== "stopped") return no(t, "cases.permReopenWhy");
  const project = state.projects.find((p) => p.status === "stopped" && p.sources.includes(kase.id));
  if (!project || kase.status !== "decided" || kase.decided?.answer !== "yes" || kase.decided.projectId !== project.id) return no(t, "cases.permReopenStopped");
  const stop = project.history.find((e) => e.type === "project.stopped");
  return isManager || (userId !== null && stop?.actorUserId === userId) ? OK : no(t, "cases.permReopenWho");
}

function onCaseInviteDeclined({ ev, t, kase, userId }: CaseCheck): Verdict {
  // An invited person says the discussion is not for them: once, while it runs, with at most one line why.
  if (!kase) return no(t, "cases.permNoCase");
  const talk = kase.discussion;
  if (kase.status !== "discussion" || !talk || userId === null || !talk.invitedUserIds.includes(userId)) return no(t, "cases.permDeclineWho");
  if (talk.declinedUserIds.includes(userId)) return no(t, "cases.permDeclineOnce");
  const why = ev.payload.why;
  return why === undefined || (typeof why === "string" && why.length <= 300) ? OK : no(t, "cases.permDeclineWhy");
}

function onOpenCaseEvent({ actor, ev, state, access, t, kase, me, userId }: CaseCheck): Verdict {
  // The same answer as for no such case: a refusal must not say that a private case exists.
  if (!kase) return no(t, "cases.permNoCase");
  const viewer = { ...me, userId };
  const ctx = { seats: state.seats, projects: state.projects, ...access };
  if (!canOpen(kase, { me: viewer, role: actor.role, unitIds: unitsOf(viewer, access) }, ctx)) return no(t, "cases.permNoCase");
  // A step's own chat: the step must be one of this case's.
  if (ev.type === "case.commented" && ev.payload.stepId !== undefined && !kase.steps.some((s) => s.id === ev.payload.stepId)) return no(t, "cases.permStepNone");
  // A conversation about the idea (Kevin, 1 Dec 2026): with one other person, by user id, never with oneself and never inside a step's chat.
  const w = ev.payload.withUserId;
  if (ev.type === "case.commented" && w !== undefined && (typeof w !== "string" || w === "" || w.length > 64 || w === userId || ev.payload.stepId !== undefined)) return no(t, "cases.permConversation");
  return ev.type === "case.commented" && afterLastDay(kase, state) ? no(t, "cases.permLastDay") : OK;
}

function onOpenIdeaEvent({ t, idea }: CaseCheck): Verdict {
  return idea ? OK : no(t, "cases.permNoIdea");
}

function onIdeaApprovedOrFunded({ actor, t, idea }: CaseCheck): Verdict {
  if (!idea) return no(t, "cases.permNoIdea");
  return actor.role === "member" ? no(t, "cases.permApproveRole") : OK;
}

function onDayAdvanced({ ev, t, isManager }: CaseCheck): Verdict {
  if (!isManager) return no(t, "cases.permClockManager");
  const by = ev.payload.by ?? 1;
  return typeof by === "number" && Number.isInteger(by) && by >= 1 && by <= 30 ? OK : no(t, "cases.permClockRange");
}

/** The rule for each event, tried in this order: the first that applies decides; none, and the event is refused. */
const CASE_RULES: [applies: (type: string) => boolean, rule: CaseRule][] = [
  [(type) => type === "case.raised", onCaseRaised],
  [(type) => DESK_EVENTS.has(type), onDeskEvent],
  [(type) => type === "case.discussion", onCaseDiscussion],
  [(type) => type === "case.invited", onInvitedOrCheckin],
  [(type) => type === "case.checkin", onInvitedOrCheckin],
  [(type) => type === "case.withdrawn", onCaseWithdrawn],
  [(type) => type === "case.revised", onCaseRevised],
  [(type) => type.startsWith("project."), onProjectEvent],
  [(type) => type === "case.answered", onCaseAnswered],
  [(type) => type === "case.override", onCaseOverride],
  [(type) => type === "case.reviewed", onCaseReviewed],
  [(type) => type === "case.costed", onCaseCosted],
  [(type) => type === "case.provisional", onCaseProvisional],
  [(type) => type.startsWith("case.step."), onCaseStep],
  [(type) => type === "case.merged", onMergedOrLinked],
  [(type) => type === "case.linked", onMergedOrLinked],
  [(type) => type === "case.appealed", onCaseAppealed],
  [(type) => type === "case.appeal.decided", onCaseAppealDecided],
  [(type) => type === "case.reopened", onCaseReopened],
  [(type) => type === "case.invite.declined", onCaseInviteDeclined],
  [(type) => OPEN_CASE_EVENTS.has(type), onOpenCaseEvent],
  [(type) => OPEN_IDEA_EVENTS.has(type), onOpenIdeaEvent],
  [(type) => type === "idea.approved" || type === "idea.funded", onIdeaApprovedOrFunded],
  [(type) => type === "day.advanced", onDayAdvanced],
];

/**
 * One decision per case: a second one, from the app, the API or a card still open in Teams, would replace the
 * first in the reducer. A yes that names a project opens it, or joins one that is still open.
 */
function mayDecide(pl: EventPayload, kase: State["cases"][number], state: State, t: T, userId: string | null, provisional = false): Verdict {
  // Decided in the current cycle: a case that was reopened (a no that came back, a second look, a stopped project) has no decision until the next.
  if (kase.decided) return no(t, "cases.permAlreadyDecided");
  // The reducer reads whatever is not a no as a yes, so a decision says one of the two in so many words.
  if (pl.answer !== "yes" && pl.answer !== "no") return no(t, "cases.permDecideAnswer");
  const answer = pl.answer === "no" ? mayNo(pl, kase, state, t) : mayYesCome(kase, state, t, provisional);
  if (!answer.ok) return answer;
  const extras = yesExtrasFit(pl, t);
  if (!extras.ok) return extras;
  return pl.projectId === undefined ? OK : mayYesOpenProject(pl, state, t, userId);
}

/**
 * Is it time for a yes? The desk's yes comes last (30 Nov 2026): every step of this round done or removed, and no approval that said no.
 * A plain yes also waits for the review and for the approvals the company's rules ask for; 'Yes, if approved' (`provisional`) starts those.
 */
function mayYesCome(kase: State["cases"][number], state: State, t: T, provisional: boolean): Verdict {
  const blocked = yesBlockedBy(kase);
  if (blocked !== null) return no(t, blocked === "no" ? "cases.permStepSaidNo" : "cases.permStepsOpen");
  if (provisional) return OK;
  if (kase.review?.state === "pending") return no(t, "approvals.permReviewNoYes");
  // On the new way each approval the rules ask for must be a step of the round (rule-steps.ts); an old case still needs 'Yes, if approved'.
  if (onStepsWay(kase)) return missingRuleApprovals(kase, state).length > 0 ? no(t, "cases.permStepRulesMissing") : OK;
  return yesNeedsApproval(kase, state) ? no(t, "approvals.permNeedsApproval") : OK;
}

/** Are the optional parts well formed: `draft` opens the project as a draft and needs one, `raiserNote` is one short line to the raiser. */
function yesExtrasFit(pl: EventPayload, t: T): Verdict {
  if (pl.draft !== undefined && typeof pl.draft !== "boolean") return no(t, "cases.permDraftFlag");
  if (pl.raiserNote !== undefined && !(typeof pl.raiserNote === "string" && pl.raiserNote.length <= 300)) return no(t, "cases.permRaiserNote");
  return pl.draft === true && pl.projectId === undefined ? no(t, "cases.permDraftNeedsProject") : OK;
}

/** May this decision open the project it names, or join it when it is there already: a yes with a lead, and never a project that is closed. */
function mayYesOpenProject(pl: EventPayload, state: State, t: T, userId: string | null): Verdict {
  if (pl.answer !== "yes") return no(t, "cases.permYesOpensProject");
  if (!isProjectId(pl.projectId)) return no(t, "cases.permProjectId");
  if (typeof pl.lead !== "string" || !pl.lead.trim() || pl.lead.length > 120) return no(t, "cases.permProjectLead");
  const project = state.projects.find((p) => p.id === pl.projectId);
  if (!project) return OK;
  if (project.status === "stopped" || project.status === "recognised") return no(t, "cases.permProjectClosed");
  // A draft joins an open project only when the decider leads it or is on its team.
  const worksOnIt = userId !== null && (project.leadUserId === userId || project.memberUserIds.includes(userId));
  return pl.draft === true && !worksOnIt ? no(t, "cases.permDraftJoinWho") : OK;
}

/**
 * The no (Reject), as Kevin slimmed it on 30 Nov 2026: a reason of the company's fewest characters and what would make
 * it a yes are required; the category and the day it comes back are optional, and a category that needs a day or a link still needs it.
 * For Already solved or in work, the case or project that covers it. Written by a person, on the app and the Teams card alike.
 * That the link exists and the person may open it is checked at the server's boundary (server/actions/append/case.ts), which has
 * the database: this reduced state holds only a slice of the log.
 */
function mayNo(pl: EventPayload, kase: State["cases"][number], state: State, t: T): Verdict {
  const category = pl.category;
  if (category !== undefined && !(typeof category === "string" && (NO_CATEGORIES as readonly string[]).includes(category))) return no(t, "cases.permNoCategory");
  const min = state.rules.noReasonMin;
  const reason = typeof pl.reason === "string" ? pl.reason.trim() : "";
  if (reason.length < min) return no(t, "cases.permNoReasonShort", { n: min });
  if (typeof pl.reason === "string" && pl.reason.length > REASON_MAX) return no(t, "cases.permNoReasonLong", { n: REASON_MAX });
  if (!(typeof pl.changeIf === "string" && pl.changeIf.trim().length > 0 && pl.changeIf.length <= CHANGE_IF_MAX)) return no(t, "cases.permChangeIf", { n: CHANGE_IF_MAX });
  const day = pl.revisitDay;
  if (day !== undefined) {
    if (category !== undefined && !revisitAllowed(category as (typeof NO_CATEGORIES)[number])) return no(t, "cases.permRevisitNotAllowed");
    if (!(typeof day === "number" && Number.isInteger(day) && day > state.day && day <= state.day + REVISIT_MAX_AHEAD)) return no(t, "cases.permRevisitRange", { n: REVISIT_MAX_AHEAD });
  } else if (category !== undefined && revisitRequired(category as (typeof NO_CATEGORIES)[number])) return no(t, "cases.permRevisitNeeded");
  if (category === "not-now" && kase.notNowInRow >= NOT_NOW_MAX_IN_ROW) return no(t, "cases.permNotNowLimit", { n: NOT_NOW_MAX_IN_ROW });
  if (category === "duplicate") {
    const link = pl.duplicateOf;
    if (!(typeof link === "string" && link.length >= 1 && link.length <= 64) || link === kase.id) return no(t, "cases.permDuplicateTarget");
  } else if (pl.duplicateOf !== undefined) return no(t, "cases.permDuplicateNotAllowed");
  if (pl.thank !== undefined && pl.thank !== true) return no(t, "cases.permThank");
  return OK;
}

/**
 * A person's pass. Every pass needs a why of PASS_REASON_MIN characters. An asked case is passed only with the flag that keeps
 * its question. Not mine goes back, once, to the seat the case came from, and only for a holder of the seat the last pass reached. After
 * PASS_LIMIT passes by people a non-manager may only send up; a manager passes freely. A route that comes with it belongs to the seat
 * it goes to, and the new desk's date floor is the one the rule computes, never another.
 */
function mayPass(pl: EventPayload, kase: State["cases"][number], state: State, t: T, me: { seatIds: readonly string[] }, isManager: boolean): Verdict {
  if (typeof pl.why !== "string" || pl.why.trim().length < PASS_REASON_MIN) return no(t, "cases.permPassWhy", { n: PASS_REASON_MIN });
  // The reducer moves a case while it is open or in a discussion, and an asked one only when its question stays open.
  if (kase.status === "asked") {
    if (pl.keepsQuestion !== true) return no(t, "cases.permHandAsked");
  } else if (kase.status !== "open" && kase.status !== "discussion") return no(t, "cases.permHandNotOpen");
  const seat = pl.toRoleHolderId;
  if (pl.back === true && pl.up === true) return no(t, "cases.permPassBackUp");
  if (pl.back === true) {
    const last = kase.handed[kase.handed.length - 1];
    const mine = last !== undefined && last.toSeatId !== null && me.seatIds.includes(last.toSeatId);
    if (!last || last.back || last.fromSeatId === null || !mine || seat !== last.fromSeatId) return no(t, "cases.permPassNotMine");
  }
  if (!isManager && kase.passes >= PASS_LIMIT && pl.up !== true) return no(t, "cases.permPassLimit", { n: PASS_LIMIT });
  if (pl.routeId !== undefined) {
    const route = typeof pl.routeId === "string" ? state.routes.find((r) => r.id === pl.routeId) : undefined;
    if (!route || (route.ownerSeatId !== seat && route.deputySeatId !== seat)) return no(t, "cases.permPassRoute");
  }
  if (pl.dueDay !== undefined && pl.dueDay !== passDueDay(kase, state.day)) return no(t, "cases.permPassDue");
  return OK;
}

/** What every rule of a step asks: the event's payload, the idea, who asks (`userId`) and whether the idea is on their desk (`desk`, managers too). */
type StepAsk = { pl: EventPayload; kase: State["cases"][number]; state: State; t: T; userId: string | null; desk: boolean };
type StepOf = StepAsk & { step: CaseStep };

/**
 * The steps before the desk's yes (Kevin, 30 Nov 2026, features/cases/steps.ts): added, answered, reminded and removed while the idea
 * waits for its judgement.
 */
function mayStep(type: string, pl: EventPayload, kase: State["cases"][number], state: State, t: T, userId: string | null, desk: boolean): Verdict {
  if (!waitsForJudgement(kase)) return no(t, "cases.permStepClosed");
  const ask: StepAsk = { pl, kase, state, t, userId, desk };
  if (type === "case.step.added") return mayAddStep(ask);
  const step = stepInPlay(kase, pl.stepId);
  if (!step) return no(t, "cases.permStepNone");
  if (type === "case.step.answered") return mayGiveStepAnswer({ ...ask, step });
  // The rest is for the desk and for whoever added the step.
  const addedIt = userId !== null && step.byUserId === userId;
  if (!(desk || addedIt)) return no(t, "cases.permDeskOnly");
  if (type === "case.step.reminded") return mayRemindStep({ ...ask, step });
  if (type === "case.step.removed") return mayRemoveStep({ ...ask, step });
  return no(t, "cases.permNotAllowed");
}

/** Has nobody decided the idea or taken it back, and is it still with its desk (open, in a discussion, or waiting for the raiser's answer)? */
const waitsForJudgement = (kase: State["cases"][number]): boolean =>
  kase.decided === null && kase.withdrawn === null && (kase.status === "open" || kase.status === "discussion" || kase.status === "asked");

/** The step with this id, when it still counts: not removed, and of the current round. */
function stepInPlay(kase: State["cases"][number], stepId: string | undefined): CaseStep | null {
  const step = kase.steps.find((s) => s.id === stepId);
  return step && step.removed === null && step.round === stepRound(kase) ? step : null;
}

/** Is this text at most `max` characters, and there at all when it is `required`? */
function textFits(v: unknown, max: number, required: boolean): boolean {
  if (v === undefined) return !required;
  return typeof v === "string" && v.length <= max && (!required || v.trim().length > 0);
}

/** Does this name a person by user id? */
const namesPerson = (v: unknown): v is string => typeof v === "string" && v !== "" && v.length <= 64;

/** Add a step: the desk (its holders, the escalated seat, managers), never during a review. An own step and a trial need a name. */
function mayAddStep(ask: StepAsk): Verdict {
  const { pl, kase, t, desk } = ask;
  if (!desk) return no(t, "cases.permDeskOnly");
  if (kase.review?.state === "pending") return no(t, "approvals.permReviewNoYes");
  const kind = STEP_KINDS.find((k) => k === pl.stepKind);
  if (kind === undefined) return no(t, "cases.permStepKind");
  if (!textFits(pl.title, STEP_TITLE_MAX, kind === "own" || kind === "trial")) return no(t, "cases.permStepTitle", { n: STEP_TITLE_MAX });
  return ADD_STEP[kind](ask);
}

/** Whom each kind of step may ask, and what it must carry. */
const ADD_STEP: Record<StepKind, (ask: StepAsk) => Verdict> = {
  approval: mayAskApproval,
  check: ({ pl, t }) => (namesPerson(pl.toUserId) ? OK : no(t, "cases.permStepPerson")),
  // A question goes to the raiser and to nobody else.
  ask: ({ pl, kase, t }) => (kase.fromUserId !== null && pl.toUserId === kase.fromUserId ? OK : no(t, "cases.permStepAskRaiser")),
  trial: mayAskTrial,
  // The desk's own step names nobody, or whoever adds it.
  own: ({ pl, t, userId }) => (pl.toUserId === undefined || pl.toUserId === null || pl.toUserId === userId ? OK : no(t, "cases.permStepPerson")),
};

/** An approval: at most APPROVAL_STEPS_MAX a round; asks someone who holds a seat, never the raiser or the one adding it; an amount in whole euros. */
function mayAskApproval({ pl, kase, state, t, userId }: StepAsk): Verdict {
  const approver = pl.toUserId;
  if (!namesPerson(approver)) return no(t, "cases.permStepPerson");
  // The approvals the company's rules still owe count too (rule-steps.ts).
  if (approvalRoom(kase, state, approver) <= 0) return no(t, "cases.permStepApprovalsMax", { n: APPROVAL_STEPS_MAX });
  const holdsSeat = state.seats.some((s) => s.userId === approver);
  if (approver === kase.fromUserId || approver === userId || !holdsSeat) return no(t, "cases.permStepApprover");
  const eur = pl.amountEur;
  return eur === undefined || eur === null || (Number.isInteger(eur) && eur >= 0 && eur <= COST_EUR_MAX) ? OK : no(t, "approvals.permCostRange");
}

/** A trial: names a person and the day it ends, after today and at most TRIAL_MAX_DAYS ahead. */
function mayAskTrial({ pl, state, t }: StepAsk): Verdict {
  if (!namesPerson(pl.toUserId)) return no(t, "cases.permStepPerson");
  const end = pl.endDay;
  const inRange = typeof end === "number" && Number.isInteger(end) && end > state.day && end <= state.day + TRIAL_MAX_DAYS;
  return inRange ? OK : no(t, "cases.permStepTrialEnd", { n: TRIAL_MAX_DAYS });
}

/** Answer a step: only its person (for an own step without one, whoever added it), never the desk or a manager for them. */
function mayGiveStepAnswer(ask: StepOf): Verdict {
  const { step, t, userId } = ask;
  if (userId === null || stepAnswerer(step) !== userId) return no(t, "cases.permStepAnswerWho");
  return step.kind === "approval" ? mayAnswerApproval(ask) : mayFinishStep(ask);
}

/** An approval says yes or no and may change its mind, but not say the same twice; a no carries its reason. */
function mayAnswerApproval({ pl, step, t }: StepOf): Verdict {
  const said = pl.stepAnswer;
  if (said !== "yes" && said !== "no") return no(t, "cases.permStepAnswer");
  if (step.answer?.answer === said) return no(t, "cases.permStepAnswered");
  return textFits(pl.text, STEP_TEXT_MAX, said === "no") ? OK : no(t, "cases.permStepNoWhy", { n: STEP_TEXT_MAX });
}

/** Any other step is done once. A trial needs its result and a question its answer; a check and an own step may add a text. */
function mayFinishStep({ pl, step, t }: StepOf): Verdict {
  if (pl.stepAnswer !== "done") return no(t, "cases.permStepAnswer");
  if (step.answer !== null) return no(t, "cases.permStepAnswered");
  if (step.kind === "trial") return textFits(pl.text, TRIAL_RESULT_MAX, true) ? OK : no(t, "cases.permStepTrialResult", { n: TRIAL_RESULT_MAX });
  return textFits(pl.text, STEP_TEXT_MAX, step.kind === "ask") ? OK : no(t, "cases.permStepText", { n: STEP_TEXT_MAX });
}

/** Remind a step's person: while it is open, and once a day. */
function mayRemindStep({ step, state, t }: StepOf): Verdict {
  if (step.answer !== null) return no(t, "cases.permStepAnswered");
  return step.reminded.includes(state.day) ? no(t, "cases.permStepRemindedToday") : OK;
}

/** Remove a step: any but an approval that said no (nobody overrules it) and an approval the company's rules ask for, whoever added it. */
function mayRemoveStep({ kase, step, state, t }: StepOf): Verdict {
  if (step.kind !== "approval") return OK;
  if (step.answer?.answer === "no") return no(t, "cases.permStepNoStays");
  const without = { ...kase, steps: kase.steps.filter((s) => s.id !== step.id) };
  const askedByRule = step.byRule || missingRuleApprovals(without, state).some((a) => a.userId === step.toUserId);
  return askedByRule ? no(t, "cases.permStepRuleStays") : OK;
}
