"use client";
// The raise page's chat: the coach's questions and the author's answers, the progress rail on the right
// (one segment per unclear topic) and the composer docked at the bottom. Pinned on top, once NextUp has read
// the idea, the five dials as they stand now (ScoreStrip, folded). Then the idea as it was asked, with its
// details; the thinking orb under it until NextUp's first reply is ready. A reply is the one question still
// open, and what the answer before it moved; the coach's own words open from the question (DESIGN_RULES §9).
// An earlier reply shrinks to what it asked. Props in, JSX out.
// Its parts: ChatMoved, ChatQuestion, ChatAsked, ChatRail and ChatOpenCount (one file each).
import Link from "next/link";
import { useEffect, useRef } from "react";
import { useT } from "@/i18n/client";
import type { Dial, DialKey, Move, Topic } from "@/features/ideas/raise";
import { Solid } from "./raiseIcons";
import { Evaluating } from "./Evaluating";
import type { EvalRun } from "@/components/ideas/studio/useIdeaStudio";
import { ChatMoved } from "./ChatMoved";
import { ChatQuestion } from "./ChatQuestion";
import { ChatAsked } from "./ChatAsked";
import { ChatOpenCount } from "./ChatOpenCount";
import { ChatRail } from "./ChatRail";
import s from "./Raise.module.css";

// `read`: the five dials as they stand after this reply. `moved`: the dials the answer before
// it moved - the only ones shown. `open`: the point still unclear - one at most.
export type Read = { dials: Dial[]; moved: Partial<Record<DialKey, Move>>; open: Topic[]; byAi: boolean };
// `idea`: the first message - the idea as asked, its title, what was written under it and its details
// (affected, files, receiver, colleagues, meeting).
// `asked`: under an earlier reply, the point it left unclear, with where it stands now (ticked once clear).
export type ChatMsg = { id: string; role: "ai" | "user"; text: string; note?: string | null; idea?: { body: string; details: { key: string; value: string }[] }; read?: Read; asked?: PastTopic[]; link?: { label: string; href: string } };
// A point an earlier reply asked. `settled`: it is no longer on the list and nothing says it was answered - the
// model words its questions anew each turn - so it stays as it was asked, no tick and nothing to click.
export type PastTopic = Topic & { settled?: boolean };

export function RaiseChat({ msgs, scores, typing, slowNote, thinking, error, gaps, onAsk, dock, followKey }: {
  msgs: ChatMsg[];
  scores: React.ReactNode; // the five dials, pinned on top (ScoreStrip); null until NextUp has read the idea
  typing: boolean;
  slowNote: string | null; // said beside the dots once a reply takes a while (a model can take half a minute)
  thinking: { run: EvalRun; sub: string } | null; // the first reply on its way: the orb and the evaluation's real phases
  error: string;
  gaps: Topic[];
  onAsk: (g: Topic) => void;
  dock: React.ReactNode; // the composer, or Publish with Keep editing once the idea is ready (Raise.tsx)
  followKey: string; // changes when the thread grows: scroll to its end
}) {
  const t = useT();
  const scroll = useRef<HTMLDivElement>(null);
  // The thread follows its end.
  useEffect(() => {
    const el = scroll.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [followKey]);
  // Each question the coach asks gets the next number; an answer that is itself a question opens the reply's words.
  const askedBefore = (i: number) => msgs.slice(0, i).reduce((k, x) => k + (x.role !== "ai" ? 0 : x.read?.open.length ? 1 : x.asked?.length ?? 0), 0);
  return (
    <div className={s.chatView}>
      <div className={s.scrollWrap}>
        <div ref={scroll} className={s.scroll}>
          <div className={s.thread} aria-live="polite">
            {scores && <div className={s.scoresPin}>{scores}</div>}
            {!msgs.length && !typing && !thinking && (
              <div className={s.empty}>
                <h1 className={`${s.emptyTitle} ${s.heading}`}>{t("ideas.chatEmptyTitle")}</h1>
                <p className={s.emptyText}>{t("ideas.chatEmptyText")}</p>
              </div>
            )}
            {msgs.map((m, i) => {
              const q = m.role === "ai" ? m.read?.open[0] : undefined;
              const past = m.role === "ai" && !m.read && m.asked && m.asked.length > 0;
              if (q || past) {
                const before = msgs[i - 1];
                const asked = before?.role === "user" && /\?\s*$/.test(before.text);
                return (
                  <div key={m.id} className={s.msg} data-role="ai">
                    {m.read && <ChatMoved r={m.read} />}
                    {q ? <ChatQuestion n={askedBefore(i) + 1} g={q} text={m.text} open={asked} /> : <ChatAsked items={m.asked ?? []} text={m.text} />}
                  </div>
                );
              }
              return (
              <div key={m.id} className={s.msg} data-role={m.role}>
                {m.idea ? (
                  <div className={s.bubble} data-idea="true">
                    <span className={s.askTitle}>{m.text}</span>
                    {m.idea.body && <span className={s.askText}>{m.idea.body}</span>}
                  </div>
                ) : <p className={s.bubble}>{m.text}</p>}
                {m.idea && m.idea.details.length > 0 && (
                  <ul className={s.askDetails} aria-label={t("ideas.chatDetails")}>
                    {m.idea.details.map((d) => <li key={d.key + d.value} className={s.askDetail}><span className={s.askKey}>{d.key}</span>{d.value}</li>)}
                  </ul>
                )}
                {m.note && <span className={s.note}><Solid name="sparkle" size={8.25} fill="var(--nh-brand)" />{m.note}</span>}
                {m.read && <ChatMoved r={m.read} />}
                {m.link && <div className={s.quick}><Link className={s.quickBtn} data-primary="ink" href={m.link.href}>{m.link.label}</Link></div>}
              </div>
              );
            })}
            {thinking ? <Evaluating run={thinking.run} sub={thinking.sub} inChat /> : typing && (
              <div className={s.typing} aria-label={t("ideas.chatTyping")}><i /><i /><i />{slowNote && <span className={`${s.typingLabel} ${s.typingSlow}`}>{slowNote}</span>}</div>
            )}
            {error && <p className={s.error} role="alert">{error}</p>}
          </div>
        </div>
        {gaps.length > 0 && <ChatRail gaps={gaps} onAsk={onAsk} />}
        {gaps.length > 0 && <ChatOpenCount gaps={gaps} className={s.openPill} />}
      </div>
      {dock}
    </div>
  );
}
