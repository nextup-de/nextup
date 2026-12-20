"use client";
// The chats' state (OverviewChats): which conversation is open, the switcher, the drafts, where a message also goes,
// what is unread, and sending.
import { useEffect, useRef, useState } from "react";
import { useT } from "@/i18n/client";
import type { SendVia } from "./ChannelPicker";
import type { OverviewChatsProps } from "./OverviewChats";
import { lineOf } from "./chatLine";

export function useChats(p: OverviewChatsProps) {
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
  const send = () => {
    const text = draft.trim(); if (!text) return;
    p.onSend(text, outside("desk"));
    setDraft("");
  };
  const postComment = () => { const text = commentDraft.trim(); if (!text) return; p.onComment(text); setCommentDraft(""); };

  const last = p.entries[p.entries.length - 1];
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
  return {
    thread, startWith, setStartWith, list, setList, draft, setDraft, commentDraft, setCommentDraft, bodyRef, closeList,
    unreadOf, pick, setVias, viaOf, outside, send, postComment, threads, starting, cur, other, sendOther, sendStart, kept, setKept,
  };
}
