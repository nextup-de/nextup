// Review, cost, approvals and the steps before the desk's yes (30 Nov 2026).
import { otherLead, paren, quote, reason, type Sentence, type Telling } from "./say";

const ANSWER_KEY = { yes: "approvals.stepYes", conditions: "approvals.stepConditions", back: "approvals.stepBack", no: "approvals.stepNo" } as const;

const STEP_KIND_KEY = {
  approval: "dashboard.stepApproval", check: "dashboard.stepCheck", ask: "dashboard.stepAsk", trial: "dashboard.stepTrial", own: "dashboard.stepOwn",
} as const;

const STEP_ANSWER_KEY = { yes: "dashboard.evStepYes", no: "dashboard.evStepNo" } as const;

const reviewed: Sentence = ({ p, t, actor }) => {
  if (p.auto) return t("dashboard.evReviewedAuto");
  return p.to ? t("dashboard.evReviewedTo", { actor, to: p.to }) : t("dashboard.evReviewed", { actor });
};

/** Who the yes went to for approval: a first run, or a supplement for what a decided case lacked; without names when nobody has one. */
function askedApprovers({ p, t, actor, facts }: Telling): string {
  const approvers = (p.approvals ?? []).map(facts.approver).filter((n) => n !== "").join(", ");
  if (p.supplement) return approvers ? t("dashboard.evSupplement", { actor, approvers }) : t("dashboard.evSupplementNoNames", { actor });
  return approvers ? t("dashboard.evProvisional", { actor, approvers }) : t("dashboard.evProvisionalNoNames", { actor });
}

const provisional: Sentence = (x) => {
  const { p, t, actor } = x;
  if (p.resend) return t("approvals.evResent", { actor }); // the raiser sent a returned idea again
  const lead = p.supplement ? null : otherLead(x);
  return askedApprovers(x) + quote(t, p.note) + (lead ? " " + t("dashboard.evDraftLedBy", { lead }) : "");
};

const approval: Sentence = ({ p, t, actor, facts }) => {
  const said = p.approvalAnswer;
  const answer = said ? t(ANSWER_KEY[said]) : "";
  const approver = facts.answeredStep(p.runId, p.stepId);
  const head = approver ? t("dashboard.evApprovalFor", { actor, approver, answer }) : t("dashboard.evApproval", { actor, answer });
  const conditions = said === "conditions" ? quote(t, p.conditions) : "";
  const because = said === "back" || said === "no" ? reason(t, p.reason) : "";
  return head + conditions + because + (typeof p.present === "number" ? " " + t("dashboard.evPresent", { n: p.present }) : "");
};

const stepAdded: Sentence = ({ p, t, actor }) => {
  const kind = t(STEP_KIND_KEY[p.stepKind ?? "own"]);
  const step = p.title ? `${kind}: ${p.title}` : kind;
  return p.to ? t("dashboard.evStepAddedTo", { actor, step, to: p.to }) : t("dashboard.evStepAdded", { actor, step });
};

const stepAnswered: Sentence = ({ p, t, actor }) => {
  const key = p.stepAnswer === "yes" || p.stepAnswer === "no" ? STEP_ANSWER_KEY[p.stepAnswer] : "dashboard.evStepDone";
  return t(key, { actor }) + quote(t, p.text);
};

export const APPROVAL_SENTENCES: [string, Sentence][] = [
  ["case.reviewed", reviewed],
  ["case.costed", ({ p, t, actor, facts }) => t("dashboard.evCosted", { actor, eur: facts.money(p.eur ?? 0) }) + paren(t, p.basis)],
  ["case.provisional", provisional],
  ["case.approval", approval],
  ["case.step.added", stepAdded],
  ["case.step.answered", stepAnswered],
  ["case.step.reminded", ({ t, actor }) => t("dashboard.evStepReminded", { actor })],
  ["case.step.removed", ({ t, actor }) => t("dashboard.evStepRemoved", { actor })],
];
