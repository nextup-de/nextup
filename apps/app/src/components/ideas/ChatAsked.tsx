"use client";
// The raise chat's earlier replies (RaiseChat.tsx). Props in, JSX out.
import { useT } from "@/i18n/client";
import type { PastTopic } from "./RaiseChat";
import { Icon } from "./raiseIcons";
import s from "./Raise.module.css";

// An earlier reply: what it asked, one line each, ticked once it is clear; its words open from there.
export function ChatAsked({ items, text }: { items: PastTopic[]; text: string }) {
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
