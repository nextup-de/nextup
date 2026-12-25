"use client";
// "Your move" on an idea's one page (/idea?id=, DESIGN_RULES §9): the block the inbox shows, in one place (beside the idea on a laptop, on top on a
// phone), for whatever this viewer has to do with the idea: decide it on their desk, vote as an approver, answer the desk's question (quoted above
// its button), send a returned idea again, take it back, stand behind it for their team, move it to another desk. After the yes the status line is
// the way to the project. Every move is the sheet or event the page had before; who may do what stays where it is decided (features/cases/
// case-actions, features/approvals/rights). Its parts: ideaMoves (which moves there are), IdeaMoveForms (the words a move needs).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAct, useShell, useViewer, useWorkspace } from "@/components/workspace/contexts";
import { deskMoves, type IdeaProps } from "@/components/dashboard/leader/IdeaParts";
import { sortMoves, YourMove, type Move, type Moves } from "@/components/inbox/YourMove";
import { caseApprovalView } from "@/features/approvals/case-view";
import { mayResendApproval } from "@/features/approvals/rights";
import { ideaApprovalStatus } from "@/features/approvals/status";
import { caseActions } from "@/features/cases/case-actions";
import { followHref } from "@/features/cases/links";
import type { ReducedCase, State } from "@/features/cases/reducer";
import { affectedOn, followedBy } from "@/features/cases/selectors";
import { isPrivateIdea } from "@/features/cases/visibility";
import { isOpenDraft, mayReadDraft } from "@/features/projects/views";
import { useT } from "@/i18n/client";
import { ApproverMove } from "./ApproverMove";
import { MoveForm, useMoveForm } from "./IdeaMoveForms";
import { ideaMoves } from "./ideaMoves";

type CaseApprovalView = ReturnType<typeof caseApprovalView>;
const NO_MOVES: Moves = { primary: null, quiet: [], more: [] };

/** `desk`: the item as the inbox opens it, when the idea is on the viewer's desk or their view is asked (useOpenItem); null otherwise. */
export function IdeaMove({ c, desk }: { c: ReducedCase; desk: IdeaProps | null }) {
  const { S, href, serverMode, seed, log } = useWorkspace();
  const { me, role, actorUserId } = useViewer();
  const act = useAct();
  const { showToast } = useShell();
  const t = useT();
  const router = useRouter();
  const form = useMoveForm();
  const [resent, setResent] = useState(false); // one resend per click: the run that follows replaces this view
  const view = caseApprovalView(c, S, me);

  // On the viewer's desk: the desk's decision, the moves the inbox shows. A pending review forwards and never says yes: its block is the move then.
  if (desk && !view.review?.pending) return <YourMove {...deskBlock(desk)} name="desk" />;
  // An approver with a step open: the vote. It is answered on the server, so a demo without one draws none.
  if (serverMode && view.myStep) return <ApproverMove key={`${view.myStep.stepId}@${view.myStep.dueRev}`} c={c} {...voteBlock(view, view.myStep)} />;

  const lead = role !== "member";
  const actions = caseActions(c, me, role, S);
  const approval = ideaApprovalStatus(c, S);
  const routes = actions.moveToDesk ? seed.routes.filter((r) => r.id !== c.route?.id) : [];
  const moves = ideaMoves({
    c, t, act, showToast, lead, open: form.open,
    goBetter: () => router.push(href(followHref(c.id))), goRaise: () => router.push(href("/raise")),
    mine: me.userId !== null && c.fromUserId === me.userId, signedIn: me.userId !== null,
    meToo: me.userId !== null && affectedOn(log, c.id).some((a) => a.userId === me.userId), following: followedBy(log, me.userId).includes(c.id),
    mayMoveDesk: routes.length > 0, mayStartBetter: actions.betterIdea,
  });

  // The raiser sends a returned idea again. The desk's question and its no stand in the box under the stage line, with Reply and Send it again
  // (components/cases/RaiserStatus).
  const returned = approval.returned !== null && !resent && mayResendApproval({ userId: me.userId }, c) ? approval.returned : null;
  const resend: Move = {
    key: "resend", label: t("approvals.resend"), testId: "approver-resend",
    onSelect: () => { setResent(true); act.provisional(c.id, { resend: true }); showToast(t("approvals.resent")); },
  };
  // After the yes the status line is the way to the project.
  const projectId = projectToOpen(c, S, { role, userId: actorUserId });
  const status = projectId !== null
    ? <Link href={href("/projects/" + projectId)}>{t(approval.state === "approved" ? "approvals.approversDecided" : "team.ideaKindOpenProject")} →</Link>
    : returned && <span data-testid="approver-returned">{t("approvals.returnedLine", { name: returned.by, reason: returned.reason })}</span>;

  // While a move's form is open, its send button is the one filled button.
  const sorted = form.kind === null ? sortMoves(returned ? [resend, ...moves] : moves, returned ? "resend" : "") : NO_MOVES;
  return (
    <YourMove status={status} moves={sorted} name="idea">
      {form.kind === null ? null : <MoveForm c={c} form={form} lead={lead} routes={routes} />}
    </YourMove>
  );
}

/** The desk's block: where the item stands, the question it asks and the moves the inbox shows for it. */
const deskBlock = (desk: IdeaProps) => ({
  status: desk.wait ?? desk.status?.label, quote: desk.status?.quote, lines: desk.status?.changed ? [desk.status.changed] : [],
  moves: desk.moves ?? deskMoves(desk.brief, desk.onDecide), bar: desk.moves !== undefined,
});

/** The approver's block: their step, whether everybody is asked at once, and whether a council votes. */
function voteBlock({ runs }: CaseApprovalView, step: NonNullable<CaseApprovalView["myStep"]>) {
  const latest = runs[0];
  return { mine: { ...step, parallel: latest?.parallel ?? false }, council: latest?.steps.find((x) => x.id === step.stepId)?.kind === "council" };
}

/** The project the yes opened, for whoever may read it (a draft is for the people on it); null when there is none to open. */
function projectToOpen(c: ReducedCase, S: State, viewer: Parameters<typeof mayReadDraft>[1]): string | null {
  const projectId = c.decided?.answer === "yes" ? c.decided.projectId : null;
  const project = projectId ? S.projects.find((p) => p.id === projectId) : undefined;
  if (!project) return null;
  const fromPrivate = S.cases.some((x) => project.sources.includes(x.id) && isPrivateIdea(x));
  return isOpenDraft(project) && !mayReadDraft(project, viewer, fromPrivate) ? null : project.id;
}
