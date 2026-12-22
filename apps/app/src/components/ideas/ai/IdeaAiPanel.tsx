"use client";
// The NextUp AI chat on an idea's page, opened from its tab (IdeaAi.tsx): asks the assistant about the idea. It only reads.
import { useMemo, useRef, useState } from "react";
import { useAiClose } from "@/components/projects/ai/ProjectAi";
import { stripTags } from "@/features/assist/check";
import { useAssist } from "@/components/ideas/ai/useAssist";
import { useT } from "@/i18n/client";
import p from "@/components/projects/ai/ProjectAi.module.css";
import s from "./IdeaAi.module.css";

export function IdeaAiPanel({ slug, caseId, idea }: { slug: string; caseId: string; idea?: string }) {
  const t = useT();
  const onClose = useAiClose();
  const about = useMemo(() => ({ caseId, ...(idea ? { idea } : {}) }), [caseId, idea]);
  const { view, ask } = useAssist(slug, about);
  const [draft, setDraft] = useState("");
  const list = useRef<HTMLDivElement | null>(null);
  const busy = view.status === "asking";
  const acts = [t("ideas.aiActMissing"), t("ideas.aiActCase"), t("ideas.aiActShort")];
  const send = (q: string) => {
    const text = q.trim();
    if (text.length < 3 || busy || !view.available) return;
    setDraft("");
    void ask(text).then(() => list.current?.scrollTo({ top: list.current.scrollHeight }));
  };
  const empty = view.turns.length === 0 && view.status === "idle";
  const note = !view.available ? t("ideas.aiOff") : view.status === "error" ? (view.note || t("ideas.aiError")) : view.status === "blocked" ? view.note : null;

  return (
    <section className={p.panel} aria-label={t("projects.aiTitle")} data-testid="idea-ai-panel"
      onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}>
      <header className={p.head}>
        <span className={p.logo} aria-hidden="true" />
        <h2 className={p.title}>{t("projects.aiTitle")}</h2>
        <button type="button" className={p.close} onClick={onClose} title={t("projects.aiClose")} aria-label={t("projects.aiClose")}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
        </button>
      </header>

      <div className={p.body} ref={list} aria-live="polite">
        {empty ? (
          <>
            <div className={p.intro}>
              <p className={p.heading}>{t("ideas.aiHeading")}</p>
              <p className={p.lead}>{t("ideas.aiLead")}</p>
            </div>
            <ul className={p.acts}>
              {acts.map((a) => (
                <li key={a}><button type="button" className={`${p.act} ${s.act}`} onClick={() => send(a)} disabled={!view.available}>{a}</button></li>
              ))}
            </ul>
          </>
        ) : (
          <ol className={s.thread}>
            {view.turns.map((m, i) => (
              <li key={i} className={m.role === "user" ? s.mine : s.theirs} data-testid={m.role === "user" ? undefined : "idea-ai-answer"}>{stripTags(m.text)}</li>
            ))}
            {busy && (
              <>
                <li className={s.mine}>{view.question}</li>
                <li className={s.theirs} data-testid="idea-ai-answer">{view.text ? stripTags(view.text) : <span className={s.wait}>{t("ideas.aiThinking")}</span>}</li>
              </>
            )}
          </ol>
        )}
        {note && <p className={s.note} role="status">{note}</p>}
      </div>

      <form className={p.foot} onSubmit={(e) => { e.preventDefault(); send(draft); }}>
        <div className={p.composer} data-live="true">
          <textarea className={p.input} rows={2} value={draft} placeholder={t("ideas.aiPlaceholder")} aria-label={t("ideas.aiPlaceholder")}
            disabled={!view.available} data-testid="idea-ai-input"
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(draft); } }} />
          <div className={`${p.tools} ${s.tools}`}>
            <button type="submit" className={p.send} disabled={busy || draft.trim().length < 3 || !view.available} aria-label={t("projects.aiSend")} title={t("projects.aiSend")}>
              <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
          </div>
        </div>
      </form>
    </section>
  );
}
