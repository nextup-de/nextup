"use client";
// The conversation with whoever holds the idea (OverviewChats): its status, what each side wrote and what happened on
// the way, and the message box.
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n";
import type { OverviewStatus } from "@/features/cases/rows";
import s from "./Overview.module.css";
import { avatarTone } from "@/lib/avatar";
import { faceInitials } from "@/lib/utils/format";
import type { OverviewChatsProps } from "./OverviewChats";
import { lineOf } from "./chatLine";

const PILL: Partial<Record<OverviewStatus, { pill: MessageKey; tone?: "amber" | "green" }>> = {
  move: { pill: "team.chatsNeedsInfo", tone: "amber" }, asked: { pill: "team.chatsNeedsInfo", tone: "amber" }, replied: { pill: "team.chatsReplied", tone: "green" },
  approved: { pill: "team.chatsApproved", tone: "green" }, declined: { pill: "team.chatsNotNow" }, building: { pill: "team.chatsBuilding" }, shipped: { pill: "team.chatsShipped" },
};

type Props = {
  p: OverviewChatsProps; bodyRef: React.RefObject<HTMLDivElement | null>; composer: React.ReactNode;
  mineBubble: (key: string, text: React.ReactNode, when: string) => React.ReactNode;
};

export function DeskThread({ p, bodyRef, composer, mineBubble }: Props) {
  const t = useT();
  const pill = PILL[p.status];
  return (
    <div className={s.thread}>
      <div className={s.threadBody} ref={bodyRef}>
        {pill && p.entries.length > 0 && (
          <div className={s.markRow}><span className={s.label} /><span className={s.talkStatus} data-tone={pill.tone}>{t(pill.pill)}</span></div>
        )}
        {p.entries.map((e) => {
          if (e.t === "handed" || e.t === "revised" || e.t === "step") return <span key={e.id} className={s.system}>{lineOf(t, e, p.me.userId)} · {p.f(e.day)}</span>;
          if (p.me.userId !== null && e.byUserId === p.me.userId) return mineBubble(e.id, lineOf(t, e), p.f(e.day) + ("via" in e && e.via ? " · " + t("team.chatsViaTeams") : ""));
          const open = p.profileOf(e.byUserId, e.by);
          return (
            <div key={e.id} className={s.messageRow}>
              {open
                ? <button type="button" className={s.speakerAvatar} data-avatar={avatarTone(e.by)} onClick={open}
                  title={t("team.chatsView", { name: e.by })}>{faceInitials(e.by)}</button>
                : <div className={s.speakerAvatar} data-avatar={avatarTone(e.by)}>{faceInitials(e.by)}</div>}
              <div className={s.messageBody}>
                <div className={s.bubble}>{lineOf(t, e)}</div>
                <span className={s.dept}>{p.f(e.day)}{"via" in e && e.via ? " · " + t("team.chatsViaTeams") : ""}</span>
              </div>
            </div>
          );
        })}
        {p.entries.length === 0 && (
          <div className={s.emptyThread}>
            <span className={s.emptyDot} />
            <span className={s.emptyText}>
              {p.canAnswer ? t("team.chatsNoReplyYet", { name: p.talk.name }) : t("team.chatsNothingSaid", { name: p.talk.name })}
            </span>
          </div>
        )}
      </div>
      {composer}
    </div>
  );
}
