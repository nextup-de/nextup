// What is already in motion on an open case, for the reader of the inbox: the discussion round, or the question that is out.
import type { IdeaProps } from "@/components/dashboard/leader/IdeaParts";
import { cameBack } from "@/features/cases/case-actions";
import type { roundState } from "@/features/cases/discussion";
import type { ReducedCase } from "@/features/cases/reducer";
import type { OpenItemContext } from "./facts";

export type RoundState = ReturnType<typeof roundState>;
type Status = NonNullable<IdeaProps["status"]>;

/** The badge while a round runs: the reader's view is asked for, or the days to the check-in. */
export function roundTag({ t }: OpenItemContext, round: RoundState, viewing: boolean): string | null {
  if (viewing) return t("leader.tagYourView");
  if (!round || round.ready) return null;
  return round.left < 0 ? t("leader.tagCheckinLate", { n: -round.left }) : t("leader.tagCheckinIn", { n: round.left });
}

/** Null when no discussion runs. */
export function discussionStatus({ look: { f }, t }: OpenItemContext, c: ReducedCase, round: RoundState, viewing: boolean): Status | null {
  const d = c.discussion;
  if (!d || !round) return null;
  const invited = d.invited.length ? d.invited.join(", ") : t("leader.nobodyYet");
  const last = d.rounds[d.rounds.length - 1];
  const label = viewing ? t("leader.askedForView")
    : round.ready ? t("leader.readyToDecide")
      : t("leader.inDiscussionRound", { round: round.round, of: round.of });
  return {
    label,
    lines: [
      ...(viewing ? [t("leader.startedBy", { by: d.by, day: f(d.startedDay) })] : []),
      ...(d.missing ? [t("leader.missingLine", { what: d.missing })] : []),
      t("leader.invitedLine", { who: invited, from: c.from }),
      ...(last ? [t(last.open.length ? "leader.checkinLineOpen" : "leader.checkinLine", {
        round: last.round, day: f(last.day), open: last.open.join(", "),
        next: last.next === "decide" ? t("leader.checkinReady") : t("leader.checkinAnother"),
      })] : []),
    ],
  };
}

/**
 * The question the desk asked and what became of it; null when none was. `backShown`: "Back from …" above the steps
 * (components/cases/IdeaSteps) already shows the answer, so "Your move" keeps only its moves.
 */
export function questionStatus({ look: { f }, t }: OpenItemContext, c: ReducedCase, { backShown }: { backShown: boolean }): Status | null {
  const q = c.question;
  if (!q) return null;
  const back = cameBack(c);
  const label = (): string => {
    if (backShown) return "";
    if (q.answer) return t("leader.answeredBy", { name: c.from });
    return q.unanswered !== null ? t("leader.noAnswer", { name: c.from }) : t("leader.questionOut");
  };
  const outcome = (): string[] => {
    if (q.answer && !back) return [t("leader.answerLine", { text: q.answer.text, day: f(q.answer.day) })];
    return q.unanswered !== null ? [t("leader.noAnswerLine", { day: f(q.unanswered) })] : [];
  };
  return {
    ...(back && !backShown
      ? { quote: back.text, changed: back.version === null ? null : t("leader.cameBackVersion", { version: back.version }) }
      : {}),
    label: label(),
    lines: [t("leader.youAsked", { text: q.text || t("leader.oneQuestion"), day: f(q.day) }), ...outcome()],
  };
}
