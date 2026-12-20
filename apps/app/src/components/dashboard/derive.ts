// Lists derived from the demo context that more than one component needs (rail counts, the
// decisions dropdown, the inbox and My cases views). Pure over the context value.
import { invitedTo, scoreVersions, versionReader, type VersionScore } from "@/features/cases/discussion";
import { cosignRow, mineRow, raisedWith, type MineRow } from "@/features/cases/rows";
import { affectedOn, onDeskOf } from "@/features/cases/selectors";
import { ideaContext } from "@/features/ideas/drafts";
import { followingOf } from "@/features/inbox/following";
import { projectOfCase } from "@/features/projects/selectors";
import { canOpen as canOpenCase, unitsOf } from "@/features/cases/visibility";
import type { DemoContext } from "./DemoProvider";
import type { ReducedCase } from "@/features/cases/reducer";
import { decisionsWaiting } from "@/features/metrics";
import { inboxCounts, inboxItems, type CommentsInboxInput } from "@/features/inbox";
import { agentForInbox } from "@/features/inbox/sources/agent";
import { visibleSimpleNav } from "@/config/nav";

// Live cases on someone's desk (open) - the number the rail shows as "Inbox" and the dev panel
// shows next to each leader; the desk including those paused on a question.
export const deskCases = (ctx: DemoContext) => ctx.D.cases.filter((c) => onDeskOf(c, ctx.me) && (c.open || c.status === "asked"));

// A manager's inbox also holds the ideas waiting on their decision (the Overview's "Waiting on
// you"): oldest wait on top. Leaders and members decide no ideas, so they get none.
export const inboxIdeas = (ctx: DemoContext) => (ctx.role === "manager" ? decisionsWaiting(ctx.D) : []);
// What the one inbox lists for the person looking: the input of `inboxItems`, built the way components/inbox/InboxPage builds it.
export const inboxInputOf = (ctx: DemoContext): CommentsInboxInput => ({
  state: ctx.S, me: ctx.me, seats: ctx.seed.seats ?? [], today: ctx.S.day, demo: ctx.demo, role: ctx.role,
  flags: { projects: ctx.flag("projects"), discussion: ctx.flag("discussion") },
  // The lead's open agent suggestions (plan AGT, D18): only where the agent exists, so the list and this badge count the same rows.
  agent: agentForInbox(ctx.log, ctx.S, { flagOn: ctx.flag("agent"), serverMode: ctx.serverMode, demo: ctx.demo }),
  // The log, which unread comments are read from (plan REM, I1): the badge and the list count the same rows.
  events: ctx.log.events,
});
// What the Inbox badge counts: every item in the one inbox (features/inbox inboxCounts total, never a sum of the overlapping counts).
export const inboxTotal = (ctx: DemoContext): number => inboxCounts(inboxItems(inboxInputOf(ctx))).total;
// How many ideas the Inbox's Following tab holds: it keeps a member's Inbox in the bar, never in its badge (Kevin, 1 Dec 2026).
export const followingTotal = (ctx: DemoContext): number => followingOf(ctx.S, ctx.me.userId, ctx.log.events).length;
/**
 * Where an opened idea sits for the person looking: in the Inbox's side view while the bar shows an Inbox, else (a raiser
 * with nothing in their inbox, whose bar has no Inbox) in the Ideas side view under Mine, beside their own ideas.
 */
export const ideaHomeOf = (ctx: DemoContext): "inbox" | "mine" =>
  visibleSimpleNav(ctx.role, ctx.flag, { inbox: inboxTotal(ctx), decisions: 0, following: followingTotal(ctx) }).some((n) => n.href === "/inbox") ? "inbox" : "mine";

// My cases: what I raised plus the ideas I co-signed, newest first. "I" is my user id (ctx.me): the
// cases whose raiser it is, the ideas it co-signed. The names on the rows are labels, only shown.
export function mineRows(ctx: DemoContext): MineRow[] {
  const { me } = ctx;
  const { promiseDays, outcomeDays } = ctx.seed;
  // With the loop on, each row follows the case past the decision: the discussion, the project it became.
  const loop = ctx.flag("discussion") || ctx.flag("projects");
  return ctx.D.cases.filter((c) => me.userId !== null && c.fromUserId === me.userId)
    .map((c) => mineRow(c, ctx.S.day, ctx.f, promiseDays, outcomeDays, loop ? { rules: ctx.S.rules, project: projectOfCase(ctx.S, c) ?? null } : undefined, ctx.locale))
    .concat(ctx.D.ideas.filter((i) => me.userId !== null && i.cosigners.some((x) => x.userId === me.userId)).map((i) => cosignRow(i, ctx.S.day, ctx.f, me, promiseDays, ctx.locale)))
    .sort((a, b) => b.sortDay - a.sortDay);
}

// Who sees which case in the lists, and who may open one by its link: one rule, by ids
// (features/cases/visibility). The lists show exactly the cases a viewer may open.
const visCtx = (ctx: DemoContext) => ({ seats: ctx.seed.seats, roles: ctx.seed.roles ?? [], projects: ctx.S.projects, members: ctx.seed.members, approvals: ctx.S.approvals });
export const canOpen = (ctx: DemoContext, c: ReducedCase) =>
  canOpenCase(c, { me: ctx.me, role: ctx.role, unitIds: unitsOf(ctx.me, visCtx(ctx)) }, visCtx(ctx));
export const visibleTo = (ctx: DemoContext, c: ReducedCase): boolean => canOpen(ctx, c);

// Everyone who stands behind a case: named when it was raised, plus everyone who said it affects them too.
export function standingOn(ctx: DemoContext, c: ReducedCase): string[] {
  const raised = raisedWith(c).affected;
  return [...raised, ...affectedOn(ctx.log, c.id).map((a) => a.name).filter((n) => !raised.includes(n))];
}

// Every version of a case, scored by the idea benchmarks (v1 as raised, then each revision), with the ▲.
export function versionsOf(ctx: DemoContext, c: ReducedCase): VersionScore[] {
  const read = versionReader(ideaContext(ctx.seed.routes, ctx.seed.goals, ctx.S.cases, ctx.seed.spend), c.id, { affected: standingOn(ctx, c), attachments: raisedWith(c).attachments });
  return scoreVersions(c.versions, read);
}

// Discussions this person was asked into ("Asked for your view"), not on their own desk and not their own.
export const askedForView = (ctx: DemoContext) => {
  const { me } = ctx;
  return ctx.D.cases.filter((c) => invitedTo(c, me) && !onDeskOf(c, me) && c.fromUserId !== me.userId);
};
