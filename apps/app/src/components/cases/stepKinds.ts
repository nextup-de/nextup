// The kinds of step the desk adds, their names and the line under each in the menu.
import type { StepKind } from "@/features/cases/steps";

export const KINDS: readonly StepKind[] = ["approval", "check", "ask", "trial", "own"];
export const KIND_KEY = { approval: "inbox.stepsKindApproval", check: "inbox.stepsKindCheck", ask: "inbox.stepsKindAsk", trial: "inbox.stepsKindTrial", own: "inbox.stepsKindOwn" } as const;
export const KIND_SUB = { approval: "inbox.stepsKindApprovalSub", check: "inbox.stepsKindCheckSub", ask: "inbox.stepsKindAskSub", trial: "inbox.stepsKindTrialSub", own: "inbox.stepsKindOwnSub" } as const;
