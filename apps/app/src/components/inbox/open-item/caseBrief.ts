// The brief of an open case as its reader needs it: how it came to the desk, the move the talk about it asks for, and why.
import { standingOn } from "@/components/dashboard/derive";
import { holdsRole } from "@/features/auth/identity";
import { costEurOf, fastLane, withDiscussion } from "@/features/cases/discussion";
import { raisedWith } from "@/features/cases/rows";
import { rescoresOn } from "@/features/cases/selectors";
import type { ReducedCase } from "@/features/cases/reducer";
import type { IdeaBrief } from "@/features/ideas/brief";
import { briefForCase } from "@/features/ideas/case-brief";
import { formatEuro } from "@/i18n/format";
import type { RoundState } from "./caseStatus";
import { briefContextOf, type OpenItemContext } from "./facts";

/** Where "Pass on" goes: the route's owner, the owner's deputy when the reader is the owner, else the triage desk. */
export function passOnTo({ look: { me }, t }: OpenItemContext, { route }: ReducedCase): string {
  if (!route) return t("leader.triageDesk");
  return holdsRole(me, route.ownerRoleId ?? null) ? route.deputy : route.owner.name;
}

/** How the case came to this desk: past its promise, or handed over; "" when it started here. */
function handedNote({ look: { me, f, seed }, t }: OpenItemContext, c: ReducedCase): string {
  const up = c.escalated;
  if (up && holdsRole(me, up.toRoleId) && !holdsRole(me, c.assigneeRoleId)) {
    return t("leader.escalatedToYou", { day: f(up.day), name: c.assignee, days: seed.promiseDays });
  }
  if (up && holdsRole(me, c.assigneeRoleId)) return t("leader.pastPromiseSince", { day: f(up.day), to: up.to });
  const last = c.handed[c.handed.length - 1];
  if (!last) return "";
  return t(last.why ? "leader.handedFromWhy" : "leader.handedFrom", { from: last.from, day: f(last.day), why: last.why ?? "" });
}

/** `viewing`: the reader was asked for their view and does not decide, so the brief carries no moves. */
export function caseBrief(o: OpenItemContext, c: ReducedCase, round: RoundState, viewing: boolean): IdeaBrief {
  const { look, t, locale } = o;
  const { S, log, seed, me, f } = look;
  const plain = briefForCase(c, briefContextOf(o), {
    promiseDays: seed.promiseDays, viewer: me, affected: standingOn(look, c), attachments: raisedWith(c).attachments,
    updates: rescoresOn(log, c.id).length, passTo: passOnTo(o, c), history: handedNote(o, c),
  });
  if (viewing && c.discussion) {
    return {
      ...plain, actions: [], rec: "", recText: t("leader.askedViewDecide", { by: c.discussion.by }), next: t("leader.commentBelow"),
      by: round ? t("leader.beforeCheckin", { day: f(round.dueDay) }) : null,
    };
  }
  if (!look.flag("discussion")) return plain;
  const limitEur = S.rules.fastLaneEur;
  return withDiscussion(plain, c, { fast: fastLane(c.body, limitEur), costEur: costEurOf(c.body), limitEur }, locale);
}

/** Why the brief recommends its move, in a few words; null when the move needs no reason. */
export function whyRecommended({ look: { S }, t, locale }: OpenItemContext, c: ReducedCase, rec: string): string | null {
  switch (rec) {
    case "yes": return t("leader.whyYes");
    case "ask": return t("leader.whyAsk");
    case "checkin": return t("leader.whyCheckin");
    case "hand": return c.route ? t("leader.whyHand", { type: c.route.type }) : null;
    case "discuss": {
      const cost = costEurOf(c.body);
      if (cost === null) return t("leader.whyCostUnknown");
      return t("leader.whyCostAbove", { cost: formatEuro(locale, cost), limit: formatEuro(locale, S.rules.fastLaneEur) });
    }
    default: return null;
  }
}
