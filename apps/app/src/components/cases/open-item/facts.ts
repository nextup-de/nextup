// What an open inbox item says in every state: its head with the badge, the people on the org chart, one line of advice.
import { madeUpProfiles } from "@/components/workspace/samples";
import type { Act, Look, Shell } from "@/components/workspace/types";
import type { FeedEntry, IdeaProps } from "@/components/cases/IdeaParts";
import { badgeTone, personFor, type IdeaBrief } from "@/features/ideas/brief";
import { raisedPhrase } from "@/features/inbox/raised";
import type { Locale, T } from "@/i18n";

/** The company as the reader sees it, what an item can do and how to say it; `now` is the time the page opened. */
export type OpenItemContext = Pick<Shell, "openSheet" | "showToast"> & { look: Look; act: Act; t: T; locale: Locale; now: Date };

export const briefContextOf = ({ look, look: { seed, samples }, t }: OpenItemContext) =>
  ({ people: seed.people, depts: seed.depts, ideas: seed.ideas, briefs: seed.briefs ?? samples?.briefs, profileOf: madeUpProfiles(look), t });

export const isViewer = ({ look: { me } }: OpenItemContext, userId: string | null | undefined): boolean =>
  me.userId !== null && userId === me.userId;

/** The day `offset` days from now. */
export function dateIn(now: Date, offset: number): Date {
  const date = new Date(now);
  date.setDate(date.getDate() + offset);
  return date;
}

type HeadFacts = {
  id: string; kind: "idea" | "case"; title: string;
  /** Days left to keep the promise; less than zero is late. */
  due: number;
  /** Nobody waits for the reader: a question is out. */
  paused: boolean;
  /** When it was raised, and whether that is known to the minute. */
  sent: Date; exact: boolean;
  /** What the badge says in place of the days left. */
  tag: string | null;
};

export function headOf({ t, locale, now }: OpenItemContext, { id, kind, title, due, paused, sent, exact, tag }: HeadFacts): IdeaProps["idea"] {
  const daysLeft = due < 0 ? t("leader.badgeLate", { n: -due }) : t("leader.badgeLeft", { n: due });
  return {
    id, kind, title, tone: badgeTone(due, paused), raised: raisedPhrase(t, sent, now, exact, locale),
    badge: tag ?? (paused ? t("leader.badgePaused") : daysLeft),
  };
}

type Line = { by: string; byUserId?: string | null; role: string; text: string; day: number };

/** A line somebody wrote. The reader's own lines say "You" and carry no card. */
export function feedEntry(o: OpenItemContext, line: Line): FeedEntry {
  const mine = isViewer(o, line.byUserId);
  return {
    name: mine ? o.t("leader.you") : line.by, role: line.role, text: line.text, when: o.look.f(line.day), mine,
    person: mine ? null : personFor(line.by, briefContextOf(o)),
  };
}

/** One line of advice (DESIGN_RULES §9): the recommended move, when it can be pressed, and why in a few words. */
export function adviceOf({ t }: OpenItemContext, brief: IdeaBrief, why: string | null): string | null {
  const recommended = brief.actions.find((a) => a.key === brief.rec && a.live);
  return recommended && why ? t("leader.advice", { move: recommended.label, why }) : null;
}
