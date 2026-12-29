"use client";
// The chats about one opened case: the right half of the Claude Design handoff "Overview", its
// markup and classes 1:1 (Overview.module.css). The threads behind a switcher: whoever holds the
// case (their question, the decision, what the two sides wrote), the Nextup AI (coming soon) and the
// feed with the case's real comments. Props in, JSX out. A message to the desk answers the open
// question when it is the viewer's to answer (onSend), and a feed comment is a comment (onComment).
import { useT } from "@/i18n/client";
import type { Me } from "@/features/auth/identity";
import type { DayFmt, OverviewStatus } from "@/features/cases/rows";
import type { ThreadEntry } from "@/features/cases/thread";
import s from "./Overview.module.css";
import { ChannelPicker } from "./ChannelPicker";
import type { Delivery } from "@/features/notify/delivery";
import { useChats } from "./useChats";
import { ChatHead } from "./ChatHead";
import { ChatComposer } from "./ChatComposer";
import { MineBubble } from "./MineBubble";
import { DeskThread } from "./DeskThread";
import { OtherThread } from "./OtherThread";
import { StartThread } from "./StartThread";
import { FeedThread } from "./FeedThread";
import { AiThread } from "./AiThread";

type Opener = ((e: React.MouseEvent<HTMLElement>) => void) | null;
type FeedComment = { name: string; userId: string | null; role: string; text: string; when: string; mine: boolean };

export type OverviewChatsProps = {
  me: Me; // the viewer's own messages sit on the right (by user id)
  talk: { name: string; sub: string }; // who the first thread is with: the desk's role and holders, or the raiser
  status: OverviewStatus;
  yourMove: boolean; // the desk thread is waiting on the viewer
  entries: ThreadEntry[];
  f: DayFmt;
  canAnswer: boolean; // a question is out and it is the viewer's to answer: sending answers it
  onSend: (text: string, sendVia?: "teams" | "mail") => void;
  /** Teams is connected for the company: the platform button may offer it. */
  teamsOn?: boolean;
  /** How far the viewer's own messages sent by Teams or mail got (message id → delivery), and sending a failed one again. */
  delivery?: { of: Record<string, Delivery>; onRetry: (id: string) => void };
  supporters: number;
  sentiment: string;
  feed: FeedComment[];
  onComment: (text: string) => void;
  profileOf: (userId: string | null, name: string) => Opener; // null: no card for this one (no user id)
  /** The idea's other conversations (Kevin, 1 Dec 2026): each step's chat with its person, and the people someone talked to about it. */
  more?: MoreThread[];
  /** How far the viewer has read each conversation (case.chat.seen: conversation id → last line read), and how to move it on. Absent: no unread counts. */
  seen?: { upTo: Record<string, string>; onSeen: (chat: string, upTo: string) => void };
  /** Start a conversation with someone about the idea: the people to pick from, and the first message. Absent: no such row. */
  start?: { people: { userId: string; name: string }[]; onStart: (userId: string, text: string) => void };
};
export type MoreThread = {
  id: string; name: string; sub: string; lines: { id: string; by: string; byUserId: string | null; text: string; day: number; via?: "teams" }[]; onSend: (text: string, sendVia?: "teams" | "mail") => void;
  /** A step's conversation (Paper "Messages · funding chat"): the step on the right of the head, and how it began - who started it, and the idea as a card. */
  aside?: string;
  opening?: { line: string; day: number; card: { kicker: string; title: string; text: string; by: string; href: string } };
};

export function OverviewChats(p: OverviewChatsProps) {
  const t = useT();
  const c = useChats(p);
  const { thread, draft, setDraft, other, starting, kept, setKept, viaOf, setVias } = c;
  const picker = (id: string, name: string) => (
    <ChannelPicker value={viaOf(id)} onChange={(v) => setVias((m) => ({ ...m, [id]: v }))} name={name} teams={!!p.teamsOn} />
  );
  // A failed delivery the writer chose to leave in NextUp only: its line goes quiet for this page.
  const mineBubble = (key: string, text: React.ReactNode, when: string) => (
    <MineBubble key={key} text={text} when={when} d={kept.has(key) ? undefined : p.delivery?.of[key]}
      onRetry={() => p.delivery?.onRetry(key)} onDismiss={() => setKept((k) => new Set([...k, key]))} />
  );
  const composer = (
    <ChatComposer value={draft} onChange={setDraft} placeholder={t(p.canAnswer ? "team.chatsAnswerPh" : "team.chatsMessagePh", { name: p.talk.name })}
      label={t("team.chatsMessage", { name: p.talk.name })} onSend={c.send} live={!!draft.trim()} picker={picker("desk", p.talk.name)} />
  );

  return (
    <div className={s.chatPane}>
      <ChatHead c={c} yourMove={p.yourMove} canStart={!!p.start} />

      {thread === "desk" && <DeskThread key="desk" p={p} bodyRef={c.bodyRef} composer={composer} mineBubble={mineBubble} />}

      {other && (
        <OtherThread key={other.id} other={other} me={p.me} f={p.f} bodyRef={c.bodyRef} mineBubble={mineBubble} composer={
          <ChatComposer value={draft} onChange={setDraft} placeholder={t("team.chatsMessagePh", { name: other.name })} label={t("team.chatsMessage", { name: other.name })}
            onSend={c.sendOther} live={!!draft.trim()} picker={picker(other.id, other.name)} />
        } />
      )}

      {starting && p.start && (
        <StartThread key="start" people={p.start.people} startWith={c.startWith} setStartWith={c.setStartWith} composer={
          <ChatComposer value={draft} onChange={setDraft} placeholder={t("team.chatsStartPh")} label={t("team.chatsStartPh")}
            onSend={c.sendStart} live={!!(draft.trim() && c.startWith)} />
        } />
      )}

      {thread === "feed" && <FeedThread key="feed" p={p} commentDraft={c.commentDraft} setCommentDraft={c.setCommentDraft} postComment={c.postComment} />}

      {thread === "ai" && <AiThread key="ai" />}
    </div>
  );
}
