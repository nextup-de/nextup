// A case on the reader's desk, or one they were asked to give their view on, as the open item.
import { stepsDeskMoves, type IdeaProps } from "@/components/dashboard/leader/IdeaParts";
import { backFrom } from "@/features/cases/back";
import { caseActions } from "@/features/cases/case-actions";
import { roundState } from "@/features/cases/discussion";
import { readableComment } from "@/features/cases/notice";
import { onStepsWay } from "@/features/cases/rule-steps";
import { commentsOn } from "@/features/cases/selectors";
import type { ReducedCase } from "@/features/cases/reducer";
import type { IdeaBrief } from "@/features/ideas/brief";
import { caseBrief, whyRecommended } from "./caseBrief";
import { caseMoves } from "./caseMoves";
import { discussionStatus, questionStatus, roundTag, type RoundState } from "./caseStatus";
import { adviceOf, dateIn, feedEntry, headOf, type OpenItemContext } from "./facts";

type Options = { viewing: boolean; onClose: () => void; push: (path: string) => void };

export function caseItem(o: OpenItemContext, c: ReducedCase, { viewing, onClose, push }: Options): IdeaProps {
  const { look } = o;
  const round = roundState(c, look.S.rules, look.S.day);
  const brief = caseBrief(o, c, round, viewing);
  const onDecide = caseMoves(o, c, brief, push);
  const steps = viewing ? null : newIdeaMoves(o, c, brief, onDecide);
  return {
    idea: caseHead(o, c, round, viewing), brief, onClose, onDecide,
    ...(steps ? { advice: null, moves: steps.moves, wait: steps.wait } : { advice: adviceOf(o, brief, whyRecommended(o, c, brief.rec)) }),
    status: discussionStatus(o, c, round, viewing) ?? questionStatus(o, c, { backShown: steps !== null && backFrom(c) !== null }),
    feed: caseFeed(o, c),
    onComment: (text: string) => o.act.comment(c.id, text),
  };
}

/** The time stands to the minute only for a case raised here today; the rest is known by its day. */
function caseHead(o: OpenItemContext, c: ReducedCase, round: RoundState, viewing: boolean): IdeaProps["idea"] {
  const { S, seed } = o.look;
  const raised = c.raisedDay === S.day ? c.history.find((e) => e.type === "case.raised" && !e.seed) : undefined;
  return headOf(o, {
    id: c.id, kind: "case", title: c.title, due: round ? round.left : seed.promiseDays - c.clock, paused: c.status === "asked",
    sent: raised ? new Date(raised.ts) : dateIn(o.now, c.raisedDay - S.day), exact: raised !== undefined, tag: roundTag(o, round, viewing),
  });
}

/** A new idea open on this desk (30 Nov 2026), not in a discussion round: Set up project comes last, after its steps. */
function newIdeaMoves({ look, t }: OpenItemContext, c: ReducedCase, brief: IdeaBrief, onDecide: (key: string) => void) {
  const { S, me, role } = look;
  if (!look.flag("projects") || c.status !== "open" || brief.actions.length === 0 || !onStepsWay(c)) return null;
  const { merge } = caseActions(c, me, role, S, (id) => S.cases.some((x) => x.id === id));
  return stepsDeskMoves(c, S, brief, onDecide, t, { merge });
}

function caseFeed(o: OpenItemContext, c: ReducedCase): IdeaProps["feed"] {
  const { look, t } = o;
  return commentsOn(look.log, c.id)
    .map((m) => readableComment(m, t))
    .map((m) => feedEntry(o, { ...m, role: m.rescore ? t("leader.newInformation") : t("leader.comment") }));
}
