"use client";
// The NextUp AI chat on an idea's page, opened from its tab (IdeaAi.tsx): asks the assistant about the idea. It only reads.
import { useMemo, useRef, useState } from "react";
import { AiIntro } from "@/components/projects/ai/AiIntro";
import { AiPanel } from "@/components/projects/ai/AiPanel";
import { AiSend } from "@/components/projects/ai/AiSend";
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
    <AiPanel testId="idea-ai-panel" onClose={onClose}>
      <div className={p.body} ref={list} aria-live="polite">
        {empty ? (
          <>
            <AiIntro heading={t("ideas.aiHeading")} lead={t("ideas.aiLead")} />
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
            <AiSend disabled={busy || draft.trim().length < 3 || !view.available} />
          </div>
        </div>
      </form>
    </AiPanel>
  );
}
