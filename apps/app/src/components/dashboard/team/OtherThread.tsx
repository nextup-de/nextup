"use client";
// One of the idea's other conversations (OverviewChats): a step's chat with its person, or someone talked to about the
// idea - how it began, with the idea as a card, what each side wrote, and the message box.
import { useT } from "@/i18n/client";
import type { Me } from "@/features/auth/identity";
import type { DayFmt } from "@/features/cases/rows";
import s from "./Overview.module.css";
import { avatarTone } from "@/lib/avatar";
import { faceInitials } from "@/lib/utils/format";
import type { MoreThread } from "./OverviewChats";

type Props = {
  other: MoreThread; me: Me; f: DayFmt; bodyRef: React.RefObject<HTMLDivElement | null>; composer: React.ReactNode;
  mineBubble: (key: string, text: React.ReactNode, when: string) => React.ReactNode;
};

export function OtherThread({ other, me, f, bodyRef, composer, mineBubble }: Props) {
  const t = useT();
  return (
    <div className={s.thread}>
      <div className={s.threadBody} ref={bodyRef}>
        {other.opening && <>
          <span className={s.system}>{f(other.opening.day)} · {other.opening.line}</span>
          <div className={s.ideaCard} data-testid="chat-idea-card">
            <span className={s.ideaKicker}>{other.opening.card.kicker}</span>
            <span className={s.ideaTitle}>{other.opening.card.title}</span>
            <span className={s.ideaText}>{other.opening.card.text}</span>
            <span className={s.ideaFoot}><span>{other.opening.card.by}</span><a href={other.opening.card.href} className={s.ideaOpen}>{t("team.chatsOpenIdea")}</a></span>
          </div>
        </>}
        {other.lines.map((e) => {
          if (me.userId !== null && e.byUserId === me.userId) return mineBubble(e.id, e.text, f(e.day) + (e.via ? " · " + t("team.chatsViaTeams") : ""));
          return (
            <div key={e.id} className={s.messageRow}>
              <div className={s.speakerAvatar} data-avatar={avatarTone(e.by)}>{faceInitials(e.by)}</div>
              <div className={s.messageBody}>
                <div className={s.bubble}>{e.text}</div>
                <span className={s.dept}>{f(e.day)}{e.via ? " · " + t("team.chatsViaTeams") : ""}</span>
              </div>
            </div>
          );
        })}
        {other.lines.length === 0 && (
          <div className={s.emptyThread}>
            <span className={s.emptyDot} />
            <span className={s.emptyText}>{t("team.chatsNothingSaid", { name: other.name })}</span>
          </div>
        )}
      </div>
      {composer}
    </div>
  );
}
