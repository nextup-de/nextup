// The one inbox (plan INB): every role's items in three asks and one order.
import { pinItems } from "@/features/overload/pinned";
import { markDue, orderItems } from "./order";
import { agentItems } from "./sources/agent";
import { approvalItems } from "./sources/approvals";
import { caseItems } from "./sources/cases";
import { commentItems, type CommentsInboxInput } from "./sources/comments";
import { projectDraftItems } from "./sources/project-draft";
import { projectMoveItems } from "./sources/project-move";
import { projectResultItems } from "./sources/project-result";
import { projectItems } from "./sources/projects";
import { stepItems } from "./sources/steps";
import type { InboxItem } from "./types";

export type { InboxAsk, InboxInput, InboxItem, InboxKind } from "./types";
export type { InboxSourceInput } from "./sources/cases";
export type { AgentInboxInput } from "./sources/agent";
export type { CommentsInboxInput } from "./sources/comments";

/**
 * What is asked of this person, from the existing state (no new table): cases, projects, project drafts, stalled projects and the lead's open agent suggestions, each item
 * once, marked late or due soon, in the inbox's order. Unread comments are one item per case, only where the case has no other row for the person (plan REM, I1). `role` is only read for what a manager alone is asked.
 */
export function inboxItems(input: CommentsInboxInput): InboxItem[] {
  const rest = [...caseItems(input), ...projectItems(input), ...projectDraftItems(input), ...projectMoveItems(input), ...projectResultItems(input), ...approvalItems(input), ...stepItems(input), ...agentItems(input)];
  // A case that is already a row for the person (to decide, a view, a question, an approval) is not listed a second time for its comments.
  const onList = new Set(rest.flatMap((i) => (i.caseId === undefined ? [] : [i.caseId])));
  const all = [...rest, ...commentItems(input).filter((i) => !onList.has(i.caseId ?? ""))];
  // A case that became an idea waiting in the same inbox says the same thing twice: the idea stays, the case goes.
  const ideaIds = new Set(all.filter((i) => i.kind === "idea").map((i) => i.id.slice("idea:".length)));
  const linked = new Set(input.state.cases.filter((c) => c.linkedIdea !== null && ideaIds.has(c.linkedIdea)).map((c) => c.id));
  const seen = new Set<string>();
  const items = all.filter((i) => {
    if (seen.has(i.id)) return false;
    seen.add(i.id);
    return i.caseId === undefined || !linked.has(i.caseId);
  });
  // A case the seat above left alone is pinned for every holder of the desk it sits on (plan OVL, D20).
  return orderItems(pinItems(items, input).map((i) => markDue(i, input.today)), input.today);
}

/**
 * The counts of a list. They overlap (a late item to decide is in `decide` and in `late`): never add them to get the
 * badge total, use `total`. `waiting` counts what is for the person to do their part of, not what waits on others.
 */
export function inboxCounts(items: readonly InboxItem[]): { total: number; decide: number; late: number; waiting: number } {
  return {
    total: items.length,
    decide: items.filter((i) => i.ask === "decide").length,
    late: items.filter((i) => i.late).length,
    waiting: items.filter((i) => i.ask === "part").length,
  };
}
