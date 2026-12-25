"use client";
// The open case's chats on the dashboard (DashboardView -> OverviewChats): the desk thread, the feed, and the idea's
// other conversations, each step's chat and the people someone talked to about it, as props.
import { conversationsOf } from "@/features/cases/conversations";
import type { CaseStep } from "@/features/cases/steps";
import { formatEuro } from "@/i18n/format";
import { useAct, useViewer, useWorkspace } from "@/components/workspace/contexts";
import { useT } from "@/i18n/client";
import type { ReducedCase } from "@/features/cases/reducer";
import type { DashRow } from "@/features/cases/rows";
import { chatsSeen, commentsOn } from "@/features/cases/selectors";
import { deskThread } from "@/features/cases/thread";
import { readableLines } from "@/features/ideas/prompts";
import { OverviewChats, type OverviewChatsProps } from "./OverviewChats";
import type { MessageDelivery } from "./useMessageDelivery";

type Props = {
  c: ReducedCase; row: DashRow; yourMove: boolean; talk: OverviewChatsProps["talk"]; canAnswer: boolean;
  feed: { supporters: number; sentiment: string }; messages: MessageDelivery;
  profileOf: OverviewChatsProps["profileOf"]; ideaPath: string; inPage: boolean;
};

export function CaseChats({ c, row, yourMove, talk, canAnswer, feed, messages, profileOf, ideaPath, inPage }: Props) {
  const t = useT();
  const { seed, log, f, locale } = useWorkspace();
  const { me } = useViewer();
  const act = useAct();
  const isMe = (userId: string | null | undefined) => me.userId !== null && userId === me.userId;
  const roleTitles = seed.roles ?? [];
  const roleTitleOf = (userId: string | null) => {
    const seat = userId === null ? undefined : seed.seats.find((x) => x.userId === userId);
    return (seat && roleTitles.find((r) => r.id === seat.roleId)?.title) || "";
  };
  // The idea's other conversations (Kevin, 1 Dec 2026): a step's chat is named by what the step asks; anyone on the org chart may be talked to.
  const nameOfUser = (userId: string) => seed.seats.find((x) => x.userId === userId)?.label ?? null;
  const stepSub = (st: CaseStep) => st.kind === "approval" ? (st.amountEur !== null ? t("team.chatsStepFunding", { amount: formatEuro(locale, st.amountEur) }) : t("team.chatsStepApproval"))
    : st.kind === "check" ? t("team.chatsStepCheck", { title: st.title }) : st.kind === "trial" ? t("team.chatsStepTrial", { title: st.title }) : t("team.chatsStepAsk");
  const talkable = [...new Map(seed.seats.filter((x) => x.userId && x.userId !== me.userId).map((x) => [x.userId as string, { userId: x.userId as string, name: x.label }])).values()];
  return (
    <OverviewChats me={me} talk={talk} status={row.status} yourMove={yourMove} entries={deskThread(c, log, seed.seats)} f={f}
      canAnswer={canAnswer} onSend={(text, via) => (canAnswer ? act.answer(c.id, text, via) : act.comment(c.id, text, via))} teamsOn={messages.teamsOn}
      delivery={messages.delivery}
      supporters={feed.supporters} sentiment={feed.sentiment}
      feed={commentsOn(log, c.id).filter((m) => !m.rescore).map((m) => ({ name: isMe(m.byUserId) ? t("team.dashYou") : m.by, userId: m.byUserId ?? null, role: isMe(m.byUserId) ? t("team.dashYou") : roleTitleOf(m.byUserId ?? null) || t("team.dashComment"), text: m.text, when: f(m.day), mine: isMe(m.byUserId) }))}
      onComment={(text) => act.comment(c.id, text)}
      profileOf={profileOf}
      more={conversationsOf(c, log, me.userId, nameOfUser).map((cv) => ({
        id: cv.id, name: cv.name, lines: cv.lines,
        sub: roleTitleOf(cv.userId) || (cv.kind === "with" ? t("team.chatsWith") : stepSub(cv.step)),
        ...(cv.kind === "step" ? {
          aside: stepSub(cv.step),
          opening: {
            line: t("team.chatsStepStarted", { by: cv.step.by }), day: cv.step.day,
            card: { kicker: t("team.chatsIdeaVersion", { v: c.versions.length }), title: c.title, text: readableLines(c.body), by: [c.from, c.fromDept].filter(Boolean).join(" · "), href: ideaPath + "?id=" + encodeURIComponent(c.id) },
          },
        } : {
          // A conversation someone started about the idea: the idea went along as its first message (Paper "Messages · interactions" 8).
          aside: t("team.chatsWith"),
          opening: {
            line: cv.lines[0]?.byUserId === me.userId ? t("team.chatsYouStarted") : t("team.chatsStartedBy", { by: cv.lines[0]?.by ?? cv.name }), day: cv.lines[0]?.day ?? 0,
            card: { kicker: t("team.chatsIdeaVersion", { v: c.versions.length }), title: c.title, text: readableLines(c.body), by: [c.from, c.fromDept].filter(Boolean).join(" · "), href: ideaPath + "?id=" + encodeURIComponent(c.id) },
          },
        }),
        onSend: (text: string, via?: "teams" | "mail") => (cv.kind === "step" ? act.stepComment(c.id, cv.step.id, text, via) : act.talk(c.id, cv.userId, text, via)),
      }))}
      start={me.userId !== null && !inPage ? { people: talkable, onStart: (userId, text) => act.talk(c.id, userId, text) } : undefined}
      seen={me.userId !== null ? { upTo: chatsSeen(log, c.id, me.userId), onSeen: (chat, upTo) => act.chatSeen(c.id, chat, upTo) } : undefined} />
  );
}
