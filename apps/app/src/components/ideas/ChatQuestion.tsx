"use client";
// The raise chat's open question (RaiseChat.tsx). Props in, JSX out.
import { useT } from "@/i18n/client";
import type { Topic } from "@/features/ideas/raise";
import { Icon } from "./raiseIcons";
import s from "./Raise.module.css";

// The one point still open, as a question with its number. It opens to the coach's own words: what it thinks
// and why the person who decides will ask this. Open from the start when the author asked something.
export function ChatQuestion({ n, g, text, open }: { n: number; g: Topic; text: string; open: boolean }) {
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
