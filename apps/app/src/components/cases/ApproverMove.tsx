"use client";
// The approver's answer to the current step (decisions A to D), as "Your move" (DESIGN_RULES §9): Approve is the filled
// button, "Do not approve" the quiet one, approve with conditions and send back sit under More; the words a choice needs open under the buttons.
// Present is asked for a council. The answer names the run, the step and the revision the page showed: a form opened before a send-back is
// refused by the server. Keyed by the step and its revision, so it starts empty again when either changes, and it sends once: the moves are off
// while the answer is on its way. Answering needs the server (answerApprovalAction), so the demo without one never draws it.
import { YourMove, type Move, type Moves } from "@/components/inbox/YourMove";
import type { ReducedCase } from "@/features/cases/reducer";
import { useT } from "@/i18n/client";
import { ApproverForm } from "./ApproverForm";
import { useApproverAnswer, type MyStep } from "./useApproverAnswer";

const NO_MOVES: Moves = { primary: null, quiet: [], more: [] };

export function ApproverMove({ c, mine, council }: { c: ReducedCase; mine: MyStep; council: boolean }) {
  const t = useT();
  const a = useApproverAnswer(c, mine, council);
  // A parallel run's no returns the idea to its raiser: a reason is all it needs, and there is no send-back.
  const returns = mine.parallel;

  const back: Move = { key: "back", label: t("approvals.sendBack"), testId: "approval-back", disabled: a.sent, onSelect: () => a.open("back") };
  const moves: Moves = {
    primary: { key: "approve", label: t("approvals.approve"), testId: "approval-approve", disabled: a.sent || !a.presentOk, onSelect: a.approve },
    quiet: [{ key: "decline", label: t("approvals.refuse"), testId: "approval-refuse", disabled: a.sent, onSelect: () => a.open("refuse") }],
    more: [
      { key: "conditions", label: t("approvals.approveConditions"), testId: "approval-conditions", disabled: a.sent, onSelect: () => a.open("conditions") },
      ...(returns ? [] : [back]),
    ],
  };
  const formShown = council || a.error !== null || a.kind !== null;

  return (
    <YourMove moves={a.kind === null ? moves : NO_MOVES} name="approval">
      {formShown && <ApproverForm a={a} council={council} stepId={mine.stepId} from={c.from} returns={returns} />}
    </YourMove>
  );
}
