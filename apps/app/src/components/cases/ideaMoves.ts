// The moves of "Your move" on an idea's one page, for whoever looks at it off its desk: which there are, in the order they show, and what each does.
// A move that needs words opens its form (IdeaMoveForms); the others act at once.
import type { useAct } from "@/components/workspace/contexts";
import type { Move } from "@/components/inbox/YourMove";
import type { ReducedCase } from "@/features/cases/reducer";
import type { T } from "@/i18n";

export type MoveFormKind = "withdraw" | "why" | "desk";

/** The idea, what the viewer is to it, and what a move can do. */
export type IdeaMoveCtx = {
  c: ReducedCase;
  t: T;
  act: ReturnType<typeof useAct>;
  showToast: (text: string) => void;
  open: (form: MoveFormKind) => void;
  goBetter: () => void;
  goRaise: () => void;
  /** The viewer raised it. */
  mine: boolean;
  lead: boolean;
  signedIn: boolean;
  /** The viewer said it affects their team too. */
  meToo: boolean;
  following: boolean;
  mayMoveDesk: boolean;
  mayStartBetter: boolean;
};

const when = (wanted: boolean, move: () => Move): Move[] => (wanted ? [move()] : []);

export function ideaMoves(x: IdeaMoveCtx): Move[] {
  const { c, t, open, mine, lead } = x;
  return [
    ...when(mine && !c.decided && (c.open || c.status === "asked"),
      () => ({ key: "withdraw", label: t("dashboard.detailWithdraw"), testId: "case-withdraw", onSelect: () => open("withdraw") })),
    // Anyone on an open case: a lead stands behind it for their team (and can take that back), an employee brings new information; both say why.
    ...when(c.open && lead, () => affectsMove(x)),
    // Follow an idea someone else raised, while it waits for its decision (Kevin, 1 Dec 2026): it shows under Following in the Inbox.
    ...when(!mine && x.signedIn && c.decided === null && c.withdrawn === null && c.status !== "merged", () => followMove(x)),
    ...when(c.open && !lead, () => ({ key: "rescore", label: t("dashboard.detailReevaluate"), onSelect: () => open("why") })),
    ...when(x.mayMoveDesk, () => ({ key: "desk", label: t("loopCase.moveDesk"), testId: "case-move-desk", onSelect: () => open("desk") })),
    // A closed one: start a better idea from it, or raise a follow-up.
    ...when(!c.open && c.withdrawn === null, () => (x.mayStartBetter
      ? { key: "better", label: t("caseSee.startBetter"), testId: "start-better-top", onSelect: x.goBetter }
      : { key: "follow", label: t("dashboard.detailFollowUp"), onSelect: x.goRaise })),
  ];
}

function affectsMove({ c, t, act, showToast, open, meToo }: IdeaMoveCtx): Move {
  if (!meToo) return { key: "affects", label: t("dashboard.detailAffects"), onSelect: () => open("why") };
  return { key: "affects", label: "✓ " + t("dashboard.detailAffects"), onSelect: () => { act.affect(c.id); showToast(t("dashboard.detailWithdrawn")); } };
}

function followMove({ c, t, act, showToast, following }: IdeaMoveCtx): Move {
  const say = t(following ? "inbox.followIdeaOff" : "inbox.followIdeaDone");
  const onSelect = () => { act.follow(c.id); showToast(say); };
  return following
    ? { key: "followIdea", label: "✓ " + t("inbox.followIdeaOn"), testId: "idea-unfollow", onSelect }
    : { key: "followIdea", label: t("inbox.followIdea"), testId: "idea-follow", onSelect };
}
