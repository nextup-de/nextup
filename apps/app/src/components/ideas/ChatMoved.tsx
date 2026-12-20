"use client";
// Under a reply in the raise chat (RaiseChat.tsx). Props in, JSX out.
import { useT } from "@/i18n/client";
import type { Read } from "./RaiseChat";
import s from "./Raise.module.css";

// What the answer moved: one chip per dial, up or down, with where it stands now. Nothing moved: nothing.
export function ChatMoved({ r }: { r: Read }) {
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
