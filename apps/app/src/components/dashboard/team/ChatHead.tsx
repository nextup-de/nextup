"use client";
// The chats' head (OverviewChats): who the open conversation is with and the switcher's button with the unread count,
// and the switcher itself - every conversation with its last line, and starting a new one.
import { useT } from "@/i18n/client";
import s from "./Overview.module.css";
import { avatarTone } from "@/lib/avatar";
import { faceInitials } from "@/lib/utils/format";
import { AiMark, FeedIcon } from "./chatIcons";
import type { useChats } from "./useChats";

type Chats = ReturnType<typeof useChats>;
type Props = { c: Chats; yourMove: boolean; canStart: boolean };

export function ChatHead({ c, yourMove, canStart }: Props) {
  const t = useT();
  const { thread, list, setList, closeList, threads, unreadOf, pick, cur, other } = c;
  return (
    <>
      <div className={s.div73}>
        <button type="button" className={s.toggleThreadList} onClick={() => setList(true)} title={t("team.chatsSwitch")} aria-label={t("team.chatsSwitch")} aria-expanded={list}>
          <svg className={s.svg5} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
          {(() => { const n = threads.reduce((sum, x) => sum + unreadOf(x.id), 0) || (yourMove && thread !== "desk" ? 1 : 0); return n > 0 ? <span className={s.backCount} data-testid="chats-unread-total">{n}</span> : null; })()}
        </button>
        <span className={s.threadProfile} data-kind={cur.kind} data-avatar={cur.kind === "person" ? avatarTone(cur.name) : undefined}>{cur.kind === "feed" ? <FeedIcon /> : cur.kind === "ai" ? <AiMark /> : cur.kind === "start" ? "+" : faceInitials(cur.name)}</span>
        <div className={s.div74}>
          <span className={s.name3}>{cur.name}</span>
          <span className={s.role}>{cur.sub}</span>
        </div>
        {other?.aside && <span className={s.threadAside}>{other.aside}</span>}
      </div>

      {list && (
        <>
          <div className={s.toggleThreadList2} onClick={closeList} aria-hidden="true" />
          <div className={s.div75} role="dialog" aria-label={t("team.chatsTitle")}>
            <div className={s.div76}>
              <div className={s.div77}>
                <button type="button" className={s.toggleThreadList3} onClick={closeList} title={t("common.close")} aria-label={t("team.chatsClose")}>
                  <svg className={s.svg} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M6 15l6-6 6 6" /></svg>
                </button>
                <span className={s.chats}>{t("team.chatsTitle")}</span>
              </div>
            </div>
            {threads.map((x) => (
              <button key={x.id} type="button" className={s.onClick} data-on={x.id === thread ? "true" : undefined} onClick={() => pick(x.id)}>
                <span className={s.initials3} data-kind={x.kind} data-avatar={x.kind === "person" ? avatarTone(x.name) : undefined}>{x.kind === "feed" ? <FeedIcon /> : x.kind === "ai" ? <AiMark /> : faceInitials(x.name)}</span>
                <span className={s.span8}>
                  <span className={s.span9}><span className={s.name4}>{x.name}</span><span className={s.when2}>{x.when}</span></span>
                  <span className={s.div10}><span className={s.preview}>{x.preview}</span>{unreadOf(x.id) > 0 ? <span className={s.unreadCount} data-testid="chats-unread">{unreadOf(x.id)}</span> : x.unread && <span className={s.span10} />}</span>
                </span>
              </button>
            ))}
            {canStart && (
              <button type="button" className={s.onClick} data-on={thread === "start" ? "true" : undefined} onClick={() => pick("start")} data-testid="chats-start">
                <span className={s.initials3} data-kind="start">+</span>
                <span className={s.chatsStartRow}>{t("team.chatsStart")}</span>
              </button>
            )}
          </div>
        </>
      )}
    </>
  );
}
