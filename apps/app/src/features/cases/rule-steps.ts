// The approvals a company's rules ask of an idea, as steps before the desk's yes (Kevin, 30 Nov 2026, nextup#1046: "company rules may add
// approval steps automatically"). The rules are the ones the old approval run used (features/approvals/rules.ts approvalsFor): the budget
// step for a cost above the desk's limit, councils, roles. Each counts through the person who heads it (approvers.ts nameApprovers), never
// the desk or the raiser, at most APPROVAL_STEPS_MAX. In a real company the clock adds them (features/due/kinds/approval.ts, kind "rule");
// in a demo company the desk adds them by hand. Either way the yes waits until each is a step of the round.
// Pure: the case and the state in, the people out.
import { approverName, nameApprovers } from "@/features/approvals/approvers";
import { requiredApprovals } from "@/features/approvals/rights";
import type { ReducedCase, State } from "./reducer";
import { APPROVAL_STEPS_MAX, currentSteps } from "./steps";

export type RuleApproval = { userId: string; name: string; amountEur: number | null };

type RuleCase = { id?: string } & Pick<
  ReducedCase, "assigneeRoleId" | "assigneeSeatId" | "routeId" | "cost" | "fromUserId" | "approvals" | "approvalRuns" | "steps" | "reopens"
>;
type RuleState = Pick<State, "approvals" | "rules" | "seats" | "ruleApprovals">;

/** An idea on the new way (30 Nov 2026): no approval run of the old way was ever started on it. Old cases keep their run. */
export const onStepsWay = (c: Pick<ReducedCase, "approvals" | "approvalRuns">): boolean => c.approvals === null && c.approvalRuns.length === 0;

/**
 * The people the company's rules ask to approve this idea, in the rules' order, with the cost on the budget step. A browser that does not
 * get the raiser's id cannot leave them out, so the server's answer goes first (`state.ruleApprovals`, server/veil.ts).
 */
export function ruleApprovals(c: RuleCase, state: RuleState): RuleApproval[] {
  const told = c.id === undefined ? undefined : state.ruleApprovals?.[c.id];
  if (told) return [...told];
  const desk = state.seats.find((s) => s.id === c.assigneeSeatId)?.userId ?? null;
  const named = nameApprovers({ steps: requiredApprovals(c, state), seats: state.seats, config: state.approvals, exclude: [desk, c.fromUserId] });
  return named.flatMap((s) => (s.userId === undefined ? [] : [{ userId: s.userId, name: approverName(state.seats, s.userId), amountEur: s.kind === "budget" ? c.cost?.eur ?? null : null }]));
}

/**
 * The rule approvals that are not yet an approval step of this round (not removed). The yes waits for every one of them; empty for an idea
 * of the old way, whose run already asked them.
 */
export function missingRuleApprovals(c: RuleCase, state: RuleState): RuleApproval[] {
  if (!onStepsWay(c)) return [];
  const asked = new Set(currentSteps(c).filter((s) => s.kind === "approval").map((s) => s.toUserId));
  return ruleApprovals(c, state).filter((a) => !asked.has(a.userId));
}

/** How many approvals the desk may still add by hand: APPROVAL_STEPS_MAX less those of the round and less the rule approvals still to come. */
export function approvalRoom(c: RuleCase, state: RuleState, adding: string | null = null): number {
  const have = currentSteps(c).filter((s) => s.kind === "approval").length;
  const owed = missingRuleApprovals(c, state).filter((a) => a.userId !== adding).length;
  return APPROVAL_STEPS_MAX - have - owed;
}
