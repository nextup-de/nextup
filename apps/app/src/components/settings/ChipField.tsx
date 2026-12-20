"use client";
// Words as chips in the org editor's role drawer.
import { useState } from "react";
import { useT } from "@/i18n/client";
import s from "./settings.module.css";

/** Words as chips, sent one per line under `name`. */
export function ChipField({ name, initial, label }: { name: string; initial: string[]; label: string }) {
  const t = useT();
  const [items, setItems] = useState(initial);
  const [draft, setDraft] = useState<string | null>(null);
  const add = () => {
    const v = (draft ?? "").trim();
    if (v && !items.includes(v)) setItems([...items, v]);
    setDraft(null);
  };
  return (
    <div className={s.chips}>
      <input type="hidden" name={name} value={items.join("\n")} />
      {items.map((x) => (
        <span key={x} className={s.chip}>
          {x}
          <button type="button" className={s.chipX} aria-label={t("settingsCompany.removeItem", { name: x })} onClick={() => setItems(items.filter((y) => y !== x))}>×</button>
        </span>
      ))}
      {draft === null ? (
        <button type="button" className={s.dashed} aria-label={label} onClick={() => setDraft("")}>+</button>
      ) : (
        <input className={`${s.input} ${s.chipInput}`} autoFocus value={draft} aria-label={label}
          onChange={(e) => setDraft(e.target.value)} onBlur={add}
          onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); add(); }
            if (e.key === "Escape") setDraft(null);
          }} />
      )}
    </div>
  );
}
