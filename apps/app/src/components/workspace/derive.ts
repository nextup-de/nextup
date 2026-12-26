// Lists derived from the demo context that more than one component needs (the bar's counts, the
// inbox and the item it opens). Pure over the context value.
import { invitedTo } from "@/features/cases/discussion";
import { scoreVersions, versionReader, type VersionScore } from "@/features/ideas/discussion";
import { cosignRow } from "@/features/cases/mine/cosign-row";
import { mineRow } from "@/features/cases/mine/mine-row";
import type { MineRow } from "@/features/cases/mine/row";
import { raisedWith } from "@/features/cases/rows";
import { affectedOn, onDeskOf } from "@/features/cases/selectors";
import { ideaContext } from "@/features/ideas/drafts";
import { followingOf } from "@/features/inbox/following";
import { projectOfCase } from "@/features/projects/selectors";
import { canOpen as canOpenCase, unitsOf } from "@/features/cases/visibility";
import type { Look } from "@/components/workspace/types";
import type { ReducedCase } from "@/features/cases/reducer";
import { decisionsWaiting } from "@/features/metrics";
import { inboxCounts, inboxItems, type CommentsInboxInput } from "@/features/inbox";
import { agentForInbox } from "@/features/inbox/sources/agent";
import { visibleSimpleNav } from "@/config/nav";

// Live cases on someone's desk (open) - where the inbox looks for the case that is open (useOpenItem);
// the desk including those paused on a question. The Inbox badge counts `inboxTotal` below.
export const deskCases = (look: Look) => look.D.cases.filter((c) => onDeskOf(c, look.me) && (c.open || c.status === "asked"));

// A manager's inbox also holds the ideas waiting on their decision (the Overview's "Waiting on
// you"): oldest wait on top. Leaders and members decide no ideas, so they get none.
export const inboxIdeas = (look: Look) => (look.role === "manager" ? decisionsWaiting(look.D) : []);
// What the one inbox lists for the person looking: the input of `inboxItems`, built the way components/inbox/InboxPage builds it.
export const inboxInputOf = (look: Look): CommentsInboxInput => ({
  state: look.S, me: look.me, seats: look.seed.seats ?? [], today: look.S.day, demo: look.demo, role: look.role,
  flags: { projects: look.flag("projects"), discussion: look.flag("discussion") },
  // The lead's open agent suggestions: only where the agent exists, so the list and this badge count the same rows.
  agent: agentForInbox(look.log, look.S, { flagOn: look.flag("agent"), serverMode: look.serverMode, demo: look.demo }),
  // The log, which unread comments are read from: the badge and the list count the same rows.
  events: look.log.events,
});
// What the Inbox badge counts: every item in the one inbox (features/inbox inboxCounts total, never a sum of the overlapping counts).
export const inboxTotal = (look: Look): number => inboxCounts(inboxItems(inboxInputOf(look))).total;
// How many ideas the Inbox's Following tab holds: it keeps a member's Inbox in the bar, never in its badge (Kevin, 1 Dec 2026).
export const followingTotal = (look: Look): number => followingOf(look.S, look.me.userId, look.log.events).length;
/**
 * Where an opened idea sits for the person looking: in the Inbox's side view while the bar shows an Inbox, else (a raiser
 * with nothing in their inbox, whose bar has no Inbox) in the Ideas side view under Mine, beside their own ideas.
 */
export const ideaHomeOf = (look: Look): "inbox" | "mine" =>
  visibleSimpleNav(look.role, look.flag, { inbox: inboxTotal(look), decisions: 0, following: followingTotal(look) })
    .some((n) => n.href === "/inbox") ? "inbox" : "mine";

// My cases: what I raised plus the ideas I co-signed, newest first. "I" is my user id (look.me): the
// cases whose raiser it is, the ideas it co-signed. The names on the rows are labels, only shown.
export function mineRows(look: Look): MineRow[] {
  const { me } = look;
  const { promiseDays, outcomeDays } = look.seed;
  // With the loop on, each row follows the case past the decision: the discussion, the project it became.
  const loop = look.flag("discussion") || look.flag("projects");
  return look.D.cases.filter((c) => me.userId !== null && c.fromUserId === me.userId)
    .map((c) => {
      const life = loop ? { rules: look.S.rules, project: projectOfCase(look.S, c) ?? null } : undefined;
      return mineRow(c, look.S.day, look.f, promiseDays, outcomeDays, life, look.locale);
    })
    .concat(look.D.ideas
      .filter((i) => me.userId !== null && i.cosigners.some((x) => x.userId === me.userId))
      .map((i) => cosignRow(i, look.S.day, look.f, me, promiseDays, look.locale)))
    .sort((a, b) => b.sortDay - a.sortDay);
}

// Who sees which case in the lists, and who may open one by its link: one rule, by ids
// (features/cases/visibility). The lists show exactly the cases a viewer may open.
const visCtx = (look: Look) => ({
  seats: look.seed.seats, roles: look.seed.roles ?? [], projects: look.S.projects, members: look.seed.members, approvals: look.S.approvals,
});
export const canOpen = (look: Look, c: ReducedCase) =>
  // Whether a raiser under a handle works in the viewer's line: the server's answer, as their id is not sent (features/cases/veil/).
  look.seed.viewerFacts?.lineCases.includes(c.id) === true ||
  canOpenCase(c, { me: look.me, role: look.role, unitIds: unitsOf(look.me, visCtx(look)) }, visCtx(look));
export const visibleTo = (look: Look, c: ReducedCase): boolean => canOpen(look, c);

// Everyone who stands behind a case: named when it was raised, plus everyone who said it affects them too.
export function standingOn(look: Look, c: ReducedCase): string[] {
  const raised = raisedWith(c).affected;
  return [...raised, ...affectedOn(look.log, c.id).map((a) => a.name).filter((n) => !raised.includes(n))];
}

// Every version of a case, scored by the idea benchmarks (v1 as raised, then each revision), with the ▲.
export function versionsOf(look: Look, c: ReducedCase): VersionScore[] {
  const context = ideaContext(look.seed.routes, look.seed.goals, look.S.cases, look.seed.spend);
  const read = versionReader(context, c.id, { affected: standingOn(look, c), attachments: raisedWith(c).attachments });
  return scoreVersions(c.versions, read);
}

// Discussions this person was asked into ("Asked for your view"), not on their own desk and not their own.
export const askedForView = (look: Look) => {
  const { me } = look;
  return look.D.cases.filter((c) => invitedTo(c, me) && !onDeskOf(c, me) && c.fromUserId !== me.userId);
};
