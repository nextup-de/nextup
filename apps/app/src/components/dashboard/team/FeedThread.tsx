"use client";
// The idea's feed in the chats (OverviewChats): supporters, comments and their mood, each comment with its person's card,
// and a box to add one.
import { useT } from "@/i18n/client";
import s from "./Overview.module.css";
import { avatarTone } from "@/lib/avatar";
import { faceInitials } from "@/lib/utils/format";
import type { OverviewChatsProps } from "./OverviewChats";

type Props = { p: OverviewChatsProps; commentDraft: string; setCommentDraft: (text: string) => void; postComment: () => void };

export function FeedThread({ p, commentDraft, setCommentDraft, postComment }: Props) {
  const t = useT();
  return (
    <div className={s.div78}>
      <div className={s.div79}>
        <div className={s.div94}>
          {p.supporters > 0 && <div className={s.div95}><span className={s.supporters}>{p.supporters}</span><span className={s.dept}>{t("team.chatsSupporterWord")}</span></div>}
          {p.feed.length > 0 && <div className={s.div95}><span className={s.supporters}>{p.feed.length}</span><span className={s.dept}>{t("team.chatsCommentWord", { count: p.feed.length })}</span></div>}
        </div>
        <span className={s.sentiment}>{p.sentiment}</span>
        {p.feed.length === 0 && <span className={s.dept}>{t("team.chatsNoComments")}</span>}
        {p.feed.map((c, k) => {
          const open = c.mine ? null : p.profileOf(c.userId, c.name);
          return (
            <div key={k} className={s.div96}>
              {open
                ? <button type="button" className={s.onProfile2} data-feed="true" data-avatar={avatarTone(c.name)} onClick={open} title={t("team.chatsView", { name: c.name })}>{faceInitials(c.name)}</button>
                : <div className={s.onProfile2} data-feed={c.mine ? undefined : "true"} data-avatar={c.mine ? undefined : avatarTone(c.name)}>{c.mine ? "ME" : faceInitials(c.name)}</div>}
              <div className={s.div97}>
                <div className={s.div98}>
                  {open ? <button type="button" className={s.onProfile3} onClick={open}>{c.name}</button> : <span className={s.onProfile3}>{c.name}</span>}
                  <span className={s.when}>{c.when}</span>
                </div>
                <span className={s.dept}>{c.role}</span>
                <span className={s.text2}>{c.text}</span>
              </div>
            </div>
          );
        })}
      </div>
      <div className={s.div101}>
        <div className={s.div102}>
          <input className={s.input2} value={commentDraft} onChange={(e) => setCommentDraft(e.target.value)} placeholder={t("team.chatsAddComment")} aria-label={t("team.chatsAddComment")}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); postComment(); } }} />
          <button type="button" className={s.sendReply} onClick={postComment} disabled={!commentDraft.trim()}>{t("team.chatsPost")}</button>
        </div>
      </div>
    </div>
  );
}
