// What the case's page says that needs working out: who it hits, its score, the desks it was on, where its clock stands, and the project
// it became. Pure readers of the workspace.
import type { Look } from "@/components/workspace/types";
import { roundState } from "@/features/cases/discussion";
import { readableComment } from "@/features/cases/notice";
import type { ReducedCase } from "@/features/cases/reducer";
import { raisedWith } from "@/features/cases/rows";
import { affectedOn, commentsOn, rescoresOn } from "@/features/cases/selectors";
import { isPrivateIdea } from "@/features/cases/visibility";
import { projectOfCase } from "@/features/projects/selectors";
import type { ReducedProject } from "@/features/projects/types";
import { isOpenDraft, mayReadDraft } from "@/features/projects/views";
import { scoreCase } from "@/features/scoring";
import type { T } from "@/i18n";

/** Every desk it has been on, in order; the last one is where it is now. */
function desksOf(c: ReducedCase): string[] {
  const chain = [c.handed.length ? c.handed[0].from : c.assignee, ...c.handed.map((h) => h.to)];
  if (c.escalated) chain.push(c.escalated.to);
  return chain;
}

/** Where a discussion stands: ready to decide, or its round and when the check-in is due. */
function roundText({ f }: Look, rs: NonNullable<ReturnType<typeof roundState>>, t: T): string {
  if (rs.ready) return t("dashboard.evReadyToDecide");
  const tail = rs.late ? t("dashboard.detailCheckinLate", { n: -rs.left }) : t("dashboard.detailCheckinOn", { date: f(rs.dueDay) });
  return t("dashboard.detailRound", { round: rs.round, of: rs.of, tail });
}

/** The case's clock in words: paused by a question, in a discussion, running against the promise, or stopped by the answer. */
export function clockText(look: Look, c: ReducedCase, t: T): string {
  const promise = look.seed.promiseDays;
  if (c.status === "asked") return t("dashboard.detailClockPaused", { n: c.clock });
  const rs = roundState(c, look.S.rules, look.S.day);
  if (c.status === "discussion" && rs) return roundText(look, rs, t);
  if (!c.open) return t("dashboard.detailAnsweredIn", { n: c.clock });
  return c.overdue ? t("dashboard.detailPastPromise", { n: c.clock - promise }) : t("dashboard.detailLeftPromise", { n: promise - c.clock });
}

/**
 * The project the case became: archived and a project, it is read-only here and the conversation goes on at the project.
 * A draft is for the people on it, the holder of its escalated seat and (unless the idea is private) managers: anyone else gets the
 * banner's "being set up" line and no link here, and no comment box either, since the conversation goes on at the draft (`hiddenDraft`).
 */
function projectOf({ S, flag, role, actorUserId }: Look, c: ReducedCase): { project: ReducedProject | undefined; hiddenDraft: boolean } {
  const accepted = c.archived && flag("projects") ? projectOfCase(S, c) : undefined;
  const hiddenDraft = accepted !== undefined && isOpenDraft(accepted)
    && !mayReadDraft(accepted, { role, userId: actorUserId }, S.cases.some((x) => accepted.sources.includes(x.id) && isPrivateIdea(x)));
  return { project: hiddenDraft ? undefined : accepted, hiddenDraft };
}

export function caseFacts(look: Look, c: ReducedCase, t: T) {
  const { log, me, seed } = look;
  const { attachments, affected: raisedFor } = raisedWith(c);
  const affected = affectedOn(log, c.id);
  const standing = [...raisedFor, ...affected.map((a) => a.name).filter((n) => !raisedFor.includes(n))];
  // The score as the dashboard scores it, re-evaluated with every piece of new information posted since.
  const updates = rescoresOn(log, c.id);
  return {
    attachments, standing, updates,
    mine: me.userId !== null && c.fromUserId === me.userId,
    reasons: affected.filter((a) => a.why), // leads say why it hits their team
    comments: commentsOn(log, c.id).map((m) => readableComment(m, t)),
    score: scoreCase({ ...c, affected: standing.length, evidence: attachments, updates: updates.length }, seed.promiseDays, t),
    chain: desksOf(c),
    ...projectOf(look, c),
  };
}
