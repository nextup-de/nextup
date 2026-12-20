"use client";
// What an opened item is built from (IdeaDetail): its props, and the moves for "Your move". The pieces it draws are
// one file each beside it: Cites, PersonCard, Blocks, Sources, ScoreRows, AiBrief, FeedBody and the rest.
import { type BadgeTone, type IdeaBrief, type Person } from "@/features/ideas/brief";
import { sortMoves, type Moves } from "@/components/inbox/YourMove";
import type { T } from "@/i18n";
import type { ReducedCase, State } from "@/features/cases/reducer";
import { missingRuleApprovals } from "@/features/cases/rule-steps";
import { yesBlockedBy } from "@/features/cases/steps";

type IdeaHeader = { id: string; kind: "idea" | "case"; title: string; badge: string; tone: BadgeTone; raised: string };
export type FeedEntry = { name: string; role: string; text: string; when: string; mine: boolean; person: Person | null }; // person: their card, when they are on the org chart

export type IdeaProps = {
  idea: IdeaHeader;
  brief: IdeaBrief;
  status: StatusNote | null; // what is already in motion: a question asked, a discussion round
  advice?: string | null; // one line: the recommended move and why, in a few words
  feed: FeedEntry[];
  onDecide: (key: string) => void; // a key of brief.actions
  onComment?: (text: string) => void; // comments are live (cases); absent = the box says "coming soon"
  onClose: () => void;
  /** The desk's moves on a new idea (stepsDeskMoves), in place of the ones its brief gives; `wait` says why Set up project waits. */
  moves?: Moves;
  wait?: string | null;
};
/** `quote`: what the raiser answered, `changed`: the version they revised it to. Both stand in "Your move". */
type StatusNote = { label: string; lines: string[]; quote?: string | null; changed?: string | null };

// The moves of an opened item for "Your move": only the live ones (a decision that needs an event that does not exist yet
// is not drawn), the one the brief recommends filled.
/**
 * The desk's moves on a new idea (Paper "KEEP · Inbox idea", Kevin 30 Nov 2026): Set up project comes last - the filled button, off while a step
 * is open, an approval said no or the rules' approvals are not steps yet, and `wait` says which; Send back and Reject beside it; Pass on and any
 * other move of the brief (Discuss first) under More. Every key opens the sheet the desk's decision had (onDecide).
 */
export function stepsDeskMoves(c: Pick<ReducedCase, "from" | "steps" | "reopens" | "assigneeRoleId" | "assigneeSeatId" | "routeId" | "cost" | "fromUserId" | "approvals" | "approvalRuns">, state: Pick<State, "approvals" | "rules" | "seats">, brief: IdeaBrief, onDecide: (k: string) => void, t: T, opts: { merge?: boolean } = {}): { moves: Moves; wait: string | null } {
  const blocked = yesBlockedBy(c);
  const wait = blocked === "no" ? t("inbox.decideAfterNo") : blocked === "open" ? t("inbox.decideAfterSteps") : missingRuleApprovals(c, state).length > 0 ? t("inbox.decideAfterRules") : null;
  const on = (key: string) => () => onDecide(key);
  const known = new Set(["yes", "yesWith", "no", "ask", "hand", "merge", "copy", "pdf"]);
  return {
    wait,
    moves: {
      primary: { key: "yes", label: t("inbox.decideSetUp"), disabled: wait !== null, testId: "decide-setup", onSelect: on("yes") },
      quiet: [
        { key: "ask", label: t("inbox.decideSendBack"), sub: t("inbox.decideSendBackSub", { name: c.from }), testId: "decide-send-back", onSelect: on("ask") },
        { key: "no", label: t("inbox.decideReject"), sub: t("inbox.decideRejectSub", { name: c.from }), danger: true, testId: "decide-reject", onSelect: on("no") },
      ],
      // The ⋯ menu (Paper "Inbox · ⋯ more menu"): Pass on, Merge with another idea, then the idea's link and the idea as a PDF.
      more: [{ key: "hand", label: t("inbox.decidePassOn"), sub: t("inbox.decidePassOnSub"), testId: "decide-pass-on", onSelect: on("hand") },
        // Set up project in one step makes the desk its lead (Kevin, 4 Dec 2026); another lead, an open project or a note to the raiser go through the sheet.
        ...(wait === null ? [{ key: "yesWith", label: t("inbox.decideSetUpWith"), sub: t("inbox.decideSetUpWithSub", { name: c.from }), testId: "decide-setup-with", onSelect: on("yesWith") }] : []),
        ...(opts.merge ? [{ key: "merge", label: t("inbox.decideMerge"), sub: t("inbox.decideMergeSub"), testId: "decide-merge", onSelect: on("merge") }] : []),
        { key: "copy", label: t("inbox.decideCopyLink"), testId: "decide-copy-link", onSelect: on("copy") },
        { key: "pdf", label: t("inbox.decideExportPdf"), testId: "decide-export-pdf", onSelect: on("pdf") },
        ...brief.actions.filter((a) => a.live && !known.has(a.key)).map((a) => ({ key: a.key, label: a.label, danger: a.danger, onSelect: on(a.key) }))],
    },
  };
}

export function deskMoves(brief: IdeaBrief, onDecide: (k: string) => void): Moves {
  return sortMoves(brief.actions.filter((d) => d.live).map((d) => ({ key: d.key, label: d.label, danger: d.danger, onSelect: () => onDecide(d.key) })), brief.rec);
}
