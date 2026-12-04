"use client";
// The raise page's chat: the coach's questions and the author's answers, the progress rail on the right
// (one segment per unclear topic) and the composer docked at the bottom. Pinned on top, once NextUp has read
// the idea, the five dials as they stand now (ScoreStrip, folded). Then the idea as it was asked, with its
// details; the thinking orb under it until NextUp's first reply is ready. A reply is the one question still
// open, and what the answer before it moved; the coach's own words open from the question (DESIGN_RULES §9).
// An earlier reply shrinks to what it asked. Props in, JSX out.
import Link from "next/link";
import { Fragment, useEffect, useRef, useState } from "react";
import { useT } from "@/i18n/client";
import type { Dial, DialKey, Move, Topic } from "@/features/ideas/raise";
import { Icon, Solid } from "./raiseIcons";
import { Evaluating } from "./RaiseStart";
import type { EvalRun } from "@/lib/use-idea-studio";
import s from "./Raise.module.css";

// `read`: the five dials as they stand after this reply. `moved`: the dials the answer before
// it moved - the only ones shown. `open`: the point still unclear - one at most.
export type Read = { dials: Dial[]; moved: Partial<Record<DialKey, Move>>; open: Topic[]; byAi: boolean };
// `idea`: the first message - the idea as asked, its title, what was written under it and its details
// (affected, files, receiver, colleagues, meeting).
// `publish`: the one "Publish" button under the latest reply, once the conversation is long enough; it opens
// the last look, from which the final document is sent.
// `asked`: under an earlier reply, the point it left unclear, with where it stands now (ticked once clear).
export type ChatMsg = { id: string; role: "ai" | "user"; text: string; note?: string | null; idea?: { body: string; details: { key: string; value: string }[] }; read?: Read; asked?: PastTopic[]; publish?: boolean; link?: { label: string; href: string } };
// A point an earlier reply asked. `settled`: it is no longer on the list and nothing says it was answered - the
// model words its questions anew each turn - so it stays as it was asked, no tick and nothing to click.
export type PastTopic = Topic & { settled?: boolean };
// A reading's point is one question, so its short name is the same words: said once.
export const repeatsAsk = (g: Topic) => g.label === g.ask.replace(/[.?]$/, "");

export function RaiseChat({ msgs, scores, typing, slowNote, thinking, error, gaps, onAsk, onPublish, dock, followKey }: {
  msgs: ChatMsg[];
  scores: React.ReactNode; // the five dials, pinned on top (ScoreStrip); null until NextUp has read the idea
  typing: boolean;
  slowNote: string | null; // said beside the dots once a reply takes a while (a model can take half a minute)
  thinking: { run: EvalRun; sub: string } | null; // the first reply on its way: the orb and the evaluation's real phases
  error: string;
  gaps: Topic[];
  onAsk: (g: Topic) => void;
  onPublish: () => void;
  dock: React.ReactNode;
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
                    {m.read && <Moved r={m.read} />}
                    {q ? <Question n={askedBefore(i) + 1} g={q} text={m.text} open={asked} /> : <Asked items={m.asked ?? []} text={m.text} />}
                    {m.publish && (
                      <div className={s.quick}>
                        <button type="button" className={s.publish} data-state="ready" onClick={onPublish}><Icon name="up" size={11.25} width={2.4} />{t("ideas.chatPublish")}</button>
                      </div>
                    )}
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
                {m.read && <Moved r={m.read} />}
                {m.link && <div className={s.quick}><Link className={s.quickBtn} data-primary="ink" href={m.link.href}>{m.link.label}</Link></div>}
                {m.publish && (
                  <div className={s.quick}>
                    <button type="button" className={s.publish} data-state="ready" onClick={onPublish}><Icon name="up" size={11.25} width={2.4} />{t("ideas.chatPublish")}</button>
                  </div>
                )}
              </div>
              );
            })}
            {thinking ? <Evaluating run={thinking.run} sub={thinking.sub} inChat /> : typing && (
              <div className={s.typing} aria-label={t("ideas.chatTyping")}><i /><i /><i />{slowNote && <span className={`${s.typingLabel} ${s.typingSlow}`}>{slowNote}</span>}</div>
            )}
            {error && <p className={s.error} role="alert">{error}</p>}
          </div>
        </div>
        {gaps.length > 0 && <Rail gaps={gaps} onAsk={onAsk} />}
        {gaps.length > 0 && <OpenCount gaps={gaps} className={s.openPill} />}
      </div>
      {dock}
    </div>
  );
}

// What the answer moved: one chip per dial, up or down, with where it stands now. Nothing moved: nothing.
function Moved({ r }: { r: Read }) {
  const t = useT();
  const rows = r.dials.filter((d) => r.moved[d.key]);
  if (!rows.length) return null;
  return (
    <div className={s.moved} role="group" aria-label={t(r.byAi ? "ideas.chatAnalysis" : "ideas.chatAnalysisRules")}>
      {rows.map((d) => {
        const up = r.moved[d.key] === "up";
        return (
          <span key={d.key} className={s.movedChip} data-move={up ? "up" : "down"} title={d.note}>
            {d.label} <span aria-label={t(up ? "ideas.chatBetter" : "ideas.chatWorse")}>{up ? "↑" : "↓"}</span> {d.scored ? d.value : ""}
          </span>
        );
      })}
    </div>
  );
}

// The one point still open, as a question with its number. It opens to the coach's own words: what it thinks
// and why the person who decides will ask this. Open from the start when the author asked something.
function Question({ n, g, text, open }: { n: number; g: Topic; text: string; open: boolean }) {
  const t = useT();
  return (
    <details className={s.q} open={open || undefined} role="group" aria-label={t("ideas.chatStillUnclear")}>
      <summary className={s.qHead}>
        <span className={s.qN}>{n}</span>
        <span className={s.qText}>{g.ask}</span>
        <span className={s.qChev} aria-hidden="true"><Icon name="down" size={10.5} width={2.6} /></span>
      </summary>
      {text && <p className={s.qBody}>{text}</p>}
    </details>
  );
}

// An earlier reply: what it asked, one line each, ticked once it is clear; its words open from there.
function Asked({ items, text }: { items: PastTopic[]; text: string }) {
  const t = useT();
  return (
    <details className={s.asked} role="group" aria-label={t("ideas.chatAsked")}>
      <summary className={s.askedHead}>
        {items.map((g) => (
          <span key={g.id} className={s.askedLine}>
            {g.status === "clear" && <span className={s.askedDone} aria-label={t("ideas.chatAnswered")}><Icon name="check" size={10.5} width={2.6} /></span>}
            {g.ask}
          </span>
        ))}
      </summary>
      {text && <p className={s.qBody}>{text}</p>}
    </details>
  );
}

const STATUS = { open: "ideas.chatStatusOpen", active: "ideas.chatStatusActive", clear: "ideas.chatStatusClear", unknown: "ideas.chatStatusUnknown" } as const;

// The unclear topics, one segment each, worked down from the top. A segment opens to its question and
// "Ask this now"; the name shows on hover.
// How many points are still to answer - publishing waits for 0 - or "done". Above the rail; on a phone,
// where the rail does not fit, as a pill above the composer.
function OpenCount({ gaps, className }: { gaps: Topic[]; className: string }) {
  const t = useT();
  const left = gaps.filter((g) => g.status === "open" || g.status === "active").length;
  return <span className={className} data-done={left === 0 || undefined} aria-live="polite">{left ? t("ideas.chatPointsOpen", { n: left }) : t("ideas.chatPointsDone")}</span>;
}

function Rail({ gaps, onAsk }: { gaps: Topic[]; onAsk: (g: Topic) => void }) {
  const t = useT();
  const [hover, setHover] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => { if (!(e.target instanceof Element && e.target.closest("[data-rail-seg]"))) setOpen(null); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(null); };
    document.addEventListener("click", off);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("click", off); document.removeEventListener("keydown", esc); };
  }, [open]);
  const n = gaps.length, active = gaps.findIndex((g) => g.status === "active");
  return (
    <div className={s.rail} aria-label={t("ideas.chatPointsClear", { clear: gaps.filter((g) => g.status === "clear").length, total: n })}>
      <OpenCount gaps={gaps} className={s.railLeft} />
      {/* The window is as tall as its segments at full size (the active one 81px, the rest 54px, 6px links,
          15px padding), so a short list does not float in an empty window. */}
      <div className={s.railStack} style={{ "--rail-h": Math.min(390, 81 + (n - 1) * 60 + 15) + "px" } as React.CSSProperties}>
        {gaps.map((g, i) => {
          const at = i < n / 3 ? "top" : i >= (n * 2) / 3 ? "bottom" : undefined;
          return (
            <Fragment key={g.id}>
              {i > 0 && <span className={s.link} data-s={g.status === "open" ? "open" : undefined} />}
              <span role="button" tabIndex={0} data-rail-seg="1" className={s.seg} data-s={g.status} data-hot={hover === g.id || open === g.id} aria-label={g.label + " — " + t(STATUS[g.status])} aria-expanded={open === g.id}
                onMouseEnter={() => setHover(g.id)} onMouseLeave={() => setHover((h) => (h === g.id ? null : h))}
                onClick={() => setOpen((o) => (o === g.id ? null : g.id))} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpen((o) => (o === g.id ? null : g.id)); } }}>
                {g.status === "clear" && <svg width="7.5" height="7.5" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 5.2l2 2 4-4.4" fill="none" stroke="var(--nh-on-brand)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>}
                {g.status === "active" ? String(active + 1) : g.status === "unknown" ? "?" : ""}
                {hover === g.id && open !== g.id && <span className={s.tip}>{g.label}</span>}
                {open === g.id && (
                  <div className={s.pop} data-at={at} role="dialog" aria-label={g.label} onClick={(e) => e.stopPropagation()}>
                    <div className={s.popHead}>
                      <span className={s.popTitle}>{g.label}</span>
                      <span className={s.popStatus}>{t(STATUS[g.status])}</span>
                      <button type="button" className={s.popX} title={t("common.close")} aria-label={t("common.close")} onClick={() => setOpen(null)}><Icon name="x" size={7.5} width={3} /></button>
                    </div>
                    {g.ask && !repeatsAsk(g) && (
                      <div className={s.popBlock}>
                        <span className={s.popKey}>{g.status === "unknown" ? t("ideas.chatKeyUnknown") : g.status === "active" ? t("ideas.chatKeyActive") : t("ideas.chatKeyOpen")}</span>
                        <span>{g.ask}</span>
                      </div>
                    )}
                    {(g.status === "open" || g.status === "unknown") && <button type="button" className={s.askNow} onClick={() => { setOpen(null); onAsk(g); }}>{t("ideas.chatAskNow")}</button>}
                  </div>
                )}
              </span>
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}
