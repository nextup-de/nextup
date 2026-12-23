"use client";
// The approvals behind a draft: the case with the runs of the yes that opened it, whether the draft waits for them, and what Start still lacks.
import { useAct, useViewer, useWorkspace } from "@/components/workspace/contexts";
import { unmetApprovals } from "@/features/approvals/rights";
import { stepLabel } from "@/features/approvals/steps";
import type { ApprovalRule, ApprovalStepInput } from "@/features/approvals/types";
import type { ReducedProject } from "@/features/projects/types";

const ruleText = (rule: ApprovalRule) =>
  [rule.kind, rule.roleId ?? rule.councilId, rule.minEur !== null ? `≥ ${rule.minEur}` : ""].filter(Boolean).join(" ");

const askedStep = (m: ApprovalStepInput) => ({
  kind: m.kind, ...(m.roleId !== undefined ? { roleId: m.roleId } : {}), ...(m.councilId !== undefined ? { councilId: m.councilId } : {}),
  byHand: m.byHand === true,
});

/** `lead`: the viewer leads the draft. */
export function useDraftApprovals(p: ReducedProject, lead: boolean) {
  const { S } = useWorkspace();
  const { actorUserId } = useViewer();
  const act = useAct();
  const kase = S.cases.find((c) => p.sources.includes(c.id) && (c.approvals !== null || c.approvalRuns.length > 0)) ?? null;
  const waits = p.waitsForApproval ?? false;
  const unmet = kase && !waits ? unmetApprovals(kase, S) : { missing: [], broken: [] };
  return {
    kase, waits,
    /** The approvals a new yes would need, by name; null when none is missing. */
    missing: unmet.missing.length > 0
      ? unmet.missing.map((m) => stepLabel(m, S.approvals, S.approvals.roles).name).filter(Boolean).join(", ")
      : null,
    /** The rules nobody can answer, as text; null when every rule has its approver. */
    broken: unmet.broken.length > 0 ? unmet.broken.map(ruleText).join("; ") : null,
    /** The lead and whoever said the yes may ask for what is missing. */
    mayAsk: kase !== null && (lead || (kase.decided?.byUserId ?? null) === actorUserId),
    askMissing: () => {
      if (kase && unmet.missing.length > 0) act.provisional(kase.id, { supplement: true, approvals: unmet.missing.map(askedStep) });
    },
  };
}

export type DraftApprovals = ReturnType<typeof useDraftApprovals>;
