"use client";
// The chats about one opened case: the right half of the Claude Design handoff "Overview", its
// markup and classes 1:1 (Overview.module.css). The threads behind a switcher: whoever holds the
// case (their question, the decision, what the two sides wrote), the Nextup AI (coming soon) and the
// feed with the case's real comments. Props in, JSX out. A message to the desk answers the open
// question when it is the viewer's to answer (onSend), and a feed comment is a comment (onComment).
import { useEffect, useRef, useState } from "react";
import { initialsOf } from "@/components/dashboard/leader/IdeaParts";
import { useT } from "@/i18n/client";
import type { MessageKey, T } from "@/i18n";
import type { Me } from "@/features/auth/identity";
import type { DayFmt, OverviewStatus } from "@/features/cases/rows";
import type { ThreadEntry } from "@/features/cases/thread";
import s from "./Overview.module.css";
import { ChannelPicker, DeliveryLine, type SendVia } from "./ChannelPicker";
import type { Delivery } from "@/features/notify/delivery";
import { avatarTone } from "@/lib/avatar";

type Opener = ((e: React.MouseEvent<HTMLElement>) => void) | null;
export type FeedComment = { name: string; userId: string | null; role: string; text: string; when: string; mine: boolean };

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

const PILL: Partial<Record<OverviewStatus, { pill: MessageKey; tone?: "amber" | "green" }>> = {
  move: { pill: "team.chatsNeedsInfo", tone: "amber" }, asked: { pill: "team.chatsNeedsInfo", tone: "amber" }, replied: { pill: "team.chatsReplied", tone: "green" },
  approved: { pill: "team.chatsApproved", tone: "green" }, declined: { pill: "team.chatsNotNow" }, building: { pill: "team.chatsBuilding" }, shipped: { pill: "team.chatsShipped" },
};

const Doc = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--nh-ink-2)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5M9 13h6M9 17h4" /></svg>
);
const Send = () => (
  <svg className={s.svg} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5M5 12l7-7 7 7" /></svg>
);
const FeedIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="9" cy="8" r="3.2" /><path d="M3 19c.6-3 3-4.8 6-4.8s5.4 1.8 6 4.8" /><path d="M16 5.2a3 3 0 0 1 0 5.6M18 14.4c1.7.6 2.8 2.2 3 4.6" /></svg>
);
// Nextup AI wears the NextUp mark (public/brand/nextup-mark-black.png), as a mask.
const AiMark = () => <span className={s.aiLogo} aria-hidden="true" />;

export function OverviewChats(p: OverviewChatsProps) {
  const t = useT();
  const [thread, setThread] = useState("desk"); // "desk" | "ai" | "feed" | a MoreThread's id | "start"
  const [startWith, setStartWith] = useState("");
  const [list, setList] = useState(false);
  const [draft, setDraft] = useState("");
  const [commentDraft, setCommentDraft] = useState("");
  const bodyRef = useRef<HTMLDivElement>(null);
  const closeList = () => setList(false);

  // Escape closes the switcher before the page hears it (which would close the case).
  useEffect(() => {
    if (!list) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopImmediatePropagation(); setList(false); } };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [list]);

  useEffect(() => { const b = bodyRef.current; if (b) b.scrollTop = b.scrollHeight; }, [p.entries.length, thread]);

  // Unread (Paper "Messages · switch conversation": a count per conversation): what others wrote after the last line the viewer read
  // (case.chat.seen, on the server; Kevin, 4 Dec 2026).
  const linesOf = (id: string): { id: string; byUserId: string | null }[] => {
    if (id === "desk") return p.entries.filter((e) => e.t === "said" || e.t === "asked" || e.t === "answered" || e.t === "decided");
    return (p.more ?? []).find((x) => x.id === id)?.lines ?? [];
  };
  const unreadIn = (id: string): number => {
    const lines = linesOf(id), upTo = p.seen?.upTo[id];
    const from = upTo === undefined ? 0 : lines.findIndex((l) => l.id === upTo) + 1;
    return lines.slice(from).filter((l) => p.me.userId === null || l.byUserId !== p.me.userId).length;
  };
  const markSeen = (...ids: string[]) => {
    if (!p.seen) return;
    for (const id of new Set(ids)) {
      const last = linesOf(id).at(-1);
      if (last && unreadIn(id) > 0) p.seen.onSeen(id, last.id);
    }
  };
  const unreadOf = (id: string): number => (!p.seen || id === thread ? 0 : unreadIn(id));
  const pick = (id: string) => { markSeen(thread, id); setThread(id); closeList(); setDraft(""); };
  // Where a message also goes (Paper "Messages · interactions" 4): kept per conversation while the page is open; In NextUp by default.
  const [vias, setVias] = useState<Record<string, SendVia>>({});
  const viaOf = (id: string): SendVia => vias[id] ?? "app";
  const outside = (id: string) => { const v = viaOf(id); return v === "app" ? undefined : v; };
  const picker = (id: string, name: string) => (
    <ChannelPicker value={viaOf(id)} onChange={(v) => setVias((m) => ({ ...m, [id]: v }))} name={name} teams={!!p.teamsOn} />
  );
  const send = () => {
    const text = draft.trim(); if (!text) return;
    p.onSend(text, outside("desk"));
    setDraft("");
  };
  const postComment = () => { const text = commentDraft.trim(); if (!text) return; p.onComment(text); setCommentDraft(""); };

  const last = p.entries[p.entries.length - 1];
  const pill = PILL[p.status];
  const counts = t("team.chatsSupporters", { count: p.supporters }) + " · " + t("team.chatsComments", { count: p.feed.length });
  const more = p.more ?? [];
  const threads = [
    { id: "desk", kind: "person", name: p.talk.name, sub: p.talk.sub, preview: last ? lineOf(t, last) : t("team.chatsNoResponse"), when: last ? p.f(last.day) : "", unread: p.yourMove },
    // Each conversation says why it exists (Paper "Messages · interactions" 7): a step's name, or "About this idea".
    ...more.map((m) => { const l = m.lines[m.lines.length - 1]; return { id: m.id, kind: "person", name: m.name, sub: m.sub, preview: m.aside ?? m.sub, when: l ? p.f(l.day) : "", unread: false }; }),
    { id: "ai", kind: "ai", name: t("team.chatsAiName"), sub: t("team.chatsAiSub"), preview: t("team.chatsAiSub"), when: "", unread: false },
    { id: "feed", kind: "feed", name: t("team.chatsFromFeed"), sub: counts, preview: counts, when: "", unread: false },
  ];
  const starting = thread === "start" && p.start !== undefined;
  const cur = starting ? { id: "start", kind: "start", name: t("team.chatsStart"), sub: t("team.chatsStartSub"), preview: "", when: "", unread: false } : threads.find((x) => x.id === thread) ?? threads[0];
  const other = more.find((m) => m.id === thread) ?? null;
  const sendOther = () => { const text = draft.trim(); if (!text || !other) return; other.onSend(text, outside(other.id)); setDraft(""); };
  const sendStart = () => {
    const text = draft.trim();
    if (!text || !startWith || !p.start) return;
    p.start.onStart(startWith, text);
    setDraft("");
    setThread("with:" + startWith);
  };
  // A failed delivery the writer chose to leave in NextUp only: its line goes quiet for this page.
  const [kept, setKept] = useState<ReadonlySet<string>>(new Set());
  const mineBubble = (key: string, text: React.ReactNode, when: string) => {
    const d = p.delivery?.of[key];
    return (
      <div key={key} className={s.div83}><div className={s.text4}>{text}</div>
        <span className={s.when3}>{d && !kept.has(key)
          ? <DeliveryLine when={when} d={d} onRetry={() => p.delivery?.onRetry(key)} onDismiss={() => setKept((k) => new Set([...k, key]))} />
          : when}</span>
      </div>
    );
  };
  const composer = (
    <div className={s.div88}>
      <div className={s.div91}>
        <div className={s.div92}>
          <textarea className={s.textarea4} value={draft} onChange={(e) => setDraft(e.target.value)} rows={2}
            placeholder={t(p.canAnswer ? "team.chatsAnswerPh" : "team.chatsMessagePh", { name: p.talk.name })} aria-label={t("team.chatsMessage", { name: p.talk.name })}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} />
        </div>
        <div className={s.div2}>
          <span className={s.label} />
          {picker("desk", p.talk.name)}
          <button type="button" className={s.sendDesk} data-live={draft.trim() ? "true" : undefined} onClick={send} title={t("team.chatsSend")} aria-label={t("team.chatsSend")}><Send /></button>
        </div>
      </div>
    </div>
  );

  return (
    <div className={s.div72}>
      <div className={s.div73}>
        <button type="button" className={s.toggleThreadList} onClick={() => setList(true)} title={t("team.chatsSwitch")} aria-label={t("team.chatsSwitch")} aria-expanded={list}>
          <svg className={s.svg5} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
          {(() => { const n = threads.reduce((sum, x) => sum + unreadOf(x.id), 0) || (p.yourMove && thread !== "desk" ? 1 : 0); return n > 0 ? <span className={s.backCount} data-testid="chats-unread-total">{n}</span> : null; })()}
        </button>
        <span className={s.threadProfile} data-kind={cur.kind} data-avatar={cur.kind === "person" ? avatarTone(cur.name) : undefined}>{cur.kind === "feed" ? <FeedIcon /> : cur.kind === "ai" ? <AiMark /> : cur.kind === "start" ? "+" : initialsOf(cur.name)}</span>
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
                <span className={s.initials3} data-kind={x.kind} data-avatar={x.kind === "person" ? avatarTone(x.name) : undefined}>{x.kind === "feed" ? <FeedIcon /> : x.kind === "ai" ? <AiMark /> : initialsOf(x.name)}</span>
                <span className={s.span8}>
                  <span className={s.span9}><span className={s.name4}>{x.name}</span><span className={s.when2}>{x.when}</span></span>
                  <span className={s.div10}><span className={s.preview}>{x.preview}</span>{unreadOf(x.id) > 0 ? <span className={s.unreadCount} data-testid="chats-unread">{unreadOf(x.id)}</span> : x.unread && <span className={s.span10} />}</span>
                </span>
              </button>
            ))}
            {p.start && (
              <button type="button" className={s.onClick} data-on={thread === "start" ? "true" : undefined} onClick={() => pick("start")} data-testid="chats-start">
                <span className={s.initials3} data-kind="start">+</span>
                <span className={s.chatsStartRow}>{t("team.chatsStart")}</span>
              </button>
            )}
          </div>
        </>
      )}

      {thread === "desk" && (
        <div key="desk" className={s.div78}>
          <div className={s.div79} ref={bodyRef}>
            {pill && p.entries.length > 0 && (
              <div className={s.div10}><span className={s.label} /><span className={s.label9} data-tone={pill.tone}>{t(pill.pill)}</span></div>
            )}
            {p.entries.map((e) => {
              if (e.t === "handed" || e.t === "revised" || e.t === "step") return <span key={e.id} className={s.system}>{lineOf(t, e, p.me.userId)} · {p.f(e.day)}</span>;
              if (p.me.userId !== null && e.byUserId === p.me.userId) return mineBubble(e.id, lineOf(t, e), p.f(e.day) + ("via" in e && e.via ? " · " + t("team.chatsViaTeams") : ""));
              const open = p.profileOf(e.byUserId, e.by);
              return (
                <div key={e.id} className={s.div80}>
                  {open
                    ? <button type="button" className={s.deskProfile2} data-avatar={avatarTone(e.by)} onClick={open} title={t("team.chatsView", { name: e.by })}>{initialsOf(e.by)}</button>
                    : <div className={s.deskProfile2} data-avatar={avatarTone(e.by)}>{initialsOf(e.by)}</div>}
                  <div className={s.div81}>
                    <div className={s.text3}>{lineOf(t, e)}</div>
                    <span className={s.dept}>{p.f(e.day)}{"via" in e && e.via ? " · " + t("team.chatsViaTeams") : ""}</span>
                  </div>
                </div>
              );
            })}
            {p.entries.length === 0 && (
              <div className={s.div84}>
                <span className={s.span13} />
                <span className={s.span14}>{p.canAnswer ? t("team.chatsNoReplyYet", { name: p.talk.name }) : t("team.chatsNothingSaid", { name: p.talk.name })}</span>
              </div>
            )}
          </div>
          {composer}
        </div>
      )}

      {other && (
        <div key={other.id} className={s.div78}>
          <div className={s.div79} ref={bodyRef}>
            {other.opening && <>
              <span className={s.system}>{p.f(other.opening.day)} · {other.opening.line}</span>
              <div className={s.ideaCard} data-testid="chat-idea-card">
                <span className={s.ideaKicker}>{other.opening.card.kicker}</span>
                <span className={s.ideaTitle}>{other.opening.card.title}</span>
                <span className={s.ideaText}>{other.opening.card.text}</span>
                <span className={s.ideaFoot}><span>{other.opening.card.by}</span><a href={other.opening.card.href} className={s.ideaOpen}>{t("team.chatsOpenIdea")}</a></span>
              </div>
            </>}
            {other.lines.map((e) => {
              if (p.me.userId !== null && e.byUserId === p.me.userId) return mineBubble(e.id, e.text, p.f(e.day) + (e.via ? " · " + t("team.chatsViaTeams") : ""));
              return (
                <div key={e.id} className={s.div80}>
                  <div className={s.deskProfile2} data-avatar={avatarTone(e.by)}>{initialsOf(e.by)}</div>
                  <div className={s.div81}><div className={s.text3}>{e.text}</div><span className={s.dept}>{p.f(e.day)}{e.via ? " · " + t("team.chatsViaTeams") : ""}</span></div>
                </div>
              );
            })}
            {other.lines.length === 0 && (
              <div className={s.div84}><span className={s.span13} /><span className={s.span14}>{t("team.chatsNothingSaid", { name: other.name })}</span></div>
            )}
          </div>
          <div className={s.div88}>
            <div className={s.div91}>
              <div className={s.div92}>
                <textarea className={s.textarea4} value={draft} onChange={(e) => setDraft(e.target.value)} rows={2} placeholder={t("team.chatsMessagePh", { name: other.name })} aria-label={t("team.chatsMessage", { name: other.name })}
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendOther(); } }} />
              </div>
              <div className={s.div2}>
                <span className={s.label} />
                {picker(other.id, other.name)}
                <button type="button" className={s.sendDesk} data-live={draft.trim() ? "true" : undefined} onClick={sendOther} title={t("team.chatsSend")} aria-label={t("team.chatsSend")}><Send /></button>
              </div>
            </div>
          </div>
        </div>
      )}

      {starting && p.start && (
        <div key="start" className={s.div78}>
          <div className={s.div79}>
            <label className={s.chatsStartLabel} htmlFor="chats-start-with">{t("team.chatsStartWith")}</label>
            <select id="chats-start-with" className={s.chatsStartPick} value={startWith} onChange={(e) => setStartWith(e.target.value)} data-testid="chats-start-with">
              <option value="">{t("team.chatsStartPick")}</option>
              {p.start.people.map((x) => <option key={x.userId} value={x.userId}>{x.name}</option>)}
            </select>
          </div>
          <div className={s.div88}>
            <div className={s.div91}>
              <div className={s.div92}>
                <textarea className={s.textarea4} value={draft} onChange={(e) => setDraft(e.target.value)} rows={2} placeholder={t("team.chatsStartPh")} aria-label={t("team.chatsStartPh")}
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendStart(); } }} />
              </div>
              <div className={s.div2}>
                <span className={s.label} />
                <button type="button" className={s.sendDesk} data-live={draft.trim() && startWith ? "true" : undefined} onClick={sendStart} title={t("team.chatsSend")} aria-label={t("team.chatsSend")}><Send /></button>
              </div>
            </div>
          </div>
        </div>
      )}

      {thread === "feed" && (
        <div key="feed" className={s.div78}>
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
                    ? <button type="button" className={s.onProfile2} data-feed="true" data-avatar={avatarTone(c.name)} onClick={open} title={t("team.chatsView", { name: c.name })}>{initialsOf(c.name)}</button>
                    : <div className={s.onProfile2} data-feed={c.mine ? undefined : "true"} data-avatar={c.mine ? undefined : avatarTone(c.name)}>{c.mine ? "ME" : initialsOf(c.name)}</div>}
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
      )}

      {thread === "ai" && (
        <div key="ai" className={s.div103}>
          <div className={s.div79} />
          <div className={s.div106}>
            <div className={s.div91} data-ai="true">
              <textarea className={s.textarea5} disabled tabIndex={-1} placeholder={t("team.chatsAiPh")} rows={2} aria-hidden="true" />
              <div className={s.div2}>
                <span className={s.attach}><Doc />{t("team.chatsAttach")}</span>
                <span className={s.label} />
                <span className={s.sendDesk}><Send /></span>
              </div>
            </div>
          </div>
          <div className={s.div107}>
            <span className={s.comingSoon}>{t("team.chatsComingSoon")}</span>
            <span className={s.span15}>{t("team.chatsAiSoon")}</span>
          </div>
        </div>
      )}
    </div>
  );
}

// One line for a thread entry - also the switcher's preview. `me`: the viewer, named "You" in a line about what they did.
function lineOf(t: T, e: ThreadEntry, me: string | null = null): string {
  const who = me !== null && e.byUserId === me ? t("team.dashYou") : e.by;
  if (e.t === "revised") return t("team.chatsRevised", { by: who, v: e.version });
  if (e.t === "step") {
    const title = e.title || (e.approval === "funding" ? t("cases.overviewFunding") : e.approval === "approval" ? t("cases.overviewApproval") : "");
    return title ? t("team.chatsStepAdded", { by: who, title, to: e.to }) : t("team.chatsStepAddedTo", { by: who, to: e.to });
  }
  if (e.t === "decided") return e.note || (e.answer === "yes" ? t("team.chatsYes") : t("team.chatsNo") + (e.reason ? " " + t("team.chatsReason", { reason: e.reason }) : ""));
  if (e.t === "handed") return e.auto ? t("team.chatsMissed", { by: e.by, to: e.to }) : e.why ? t("team.chatsHandedWhy", { by: e.by, to: e.to, why: e.why }) : t("team.chatsHanded", { by: e.by, to: e.to });
  return e.text;
}
