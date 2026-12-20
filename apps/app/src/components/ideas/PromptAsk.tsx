"use client";
// The start composer's questions strip (RaisePrompts.tsx sets the blocks it asks for). Props in, JSX out.
import { isBlock, PRESETS, type Prompt, type Seg } from "@/features/ideas/prompts";
import { Icon } from "./raiseIcons";
import { useT } from "@/i18n/client";
import s from "./Raise.module.css";

// The questions inside the composer, in a strip of their own above the toolbar: they appear once something is
// written or dictated, and the × hides them for this idea. Each asks for one preset block (features/ideas/prompts)
// and is gone once that block is in the text; "+ Own" adds a block with a label of the author's choosing.
// Pressing one keeps the caret where it was, so the block lands there.
const ASKS: [preset: string, key: "ideas.askImpact" | "ideas.askBlocked" | "ideas.askTried"][] = [
  [PRESETS[0], "ideas.askImpact"], [PRESETS[1], "ideas.askBlocked"], [PRESETS[2], "ideas.askTried"], // Impact, Who's blocked, Already tried
];

export function PromptAsk({ segs, onAdd, onHide }: { segs: Seg[]; onAdd: (p: Prompt) => void; onHide: () => void }) {
  const t = useT();
  const keep = (e: React.MouseEvent) => e.preventDefault();
  const have = new Set(segs.filter(isBlock).map((x) => x.label));
  const open = ASKS.filter(([label]) => !have.has(label));
  return (
    <div className={s.ask} role="group" aria-label={t("ideas.askGroup")}>
      <span className={s.askLabel}>{t("ideas.askLabel")}</span>
      {open.map(([label, key]) => (
        <button key={label} type="button" className={s.askBtn} onMouseDown={keep} onClick={() => onAdd({ label, text: "" })}>{t(key)}</button>
      ))}
      <button type="button" className={s.askOwn} onMouseDown={keep} onClick={() => onAdd({ label: "", text: "", custom: true })}><Icon name="plus" size={10} width={2.6} />{t("ideas.askOwn")}</button>
      <button type="button" className={s.askHide} onMouseDown={keep} onClick={onHide} title={t("ideas.askHide")} aria-label={t("ideas.askHide")}><Icon name="x" size={10} width={2.8} /></button>
    </div>
  );
}
