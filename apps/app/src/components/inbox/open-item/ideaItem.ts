// An idea of the demo's inbox (it has no events of its own yet) as the open item.
import type { inboxIdeas } from "@/components/dashboard/derive";
import type { IdeaProps } from "@/components/dashboard/leader/IdeaParts";
import { briefFor, personFor } from "@/features/ideas/brief";
import { adviceOf, briefContextOf, dateIn, feedEntry, headOf, isViewer, type OpenItemContext } from "./facts";

type InboxIdea = ReturnType<typeof inboxIdeas>[number];

export function ideaItem(o: OpenItemContext, idea: InboxIdea, onClose: () => void): IdeaProps {
  const { t, now, look, openSheet } = o;
  const { f, seed } = look;
  const people = briefContextOf(o);
  const brief = briefFor(idea, people);
  const asked = idea.thread.filter((m) => isViewer(o, m.byUserId));
  return {
    idea: headOf(o, {
      id: idea.id, kind: "idea", title: idea.title, due: seed.promiseDays - idea.wait, paused: false, sent: dateIn(now, -idea.wait), exact: false, tag: null,
    }),
    brief, onClose,
    advice: adviceOf(o, brief, brief.recText || null),
    feed: [
      ...brief.feed.comments.map((c) => ({
        name: c.name, role: c.role, text: c.text, when: t("leader.daysShort", { n: c.daysAgo }), mine: false, person: personFor(c.name, people),
      })),
      ...idea.thread.map((m) => feedEntry(o, { ...m, role: t("leader.askedQuestion") })),
    ],
    status: asked.length
      ? { label: t("leader.moreInfoRequested"), lines: asked.map((m) => "“" + m.text + "” · " + f(m.day)) }
      : null,
    onDecide: (key: string) => {
      if (key === "approve") openSheet("assign", idea.id, { people: idea.team.filter((n) => n !== "—" && n !== "Anonymous") });
      else if (key === "info") openSheet("askIdea", idea.id);
    },
  };
}
