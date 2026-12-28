"use client";
// Words as chips: the org editor's role drawer, and the company form's principles (./Principles.tsx).
import { useState } from "react";
import { useT } from "@/i18n/client";
import s from "./settings.module.css";

type Props = {
  name: string;
  initial: string[];
  /** Names the field of a new word; and the add button, when that shows only a "+". */
  label: string;
  /** What the add button says; without it, a "+". */
  addText?: string;
  placeholder?: string;
  invalid?: boolean;
  testIds?: { value: string; add: string };
};

/** Words as chips, sent one per line under `name`. */
export function ChipField({ name, initial, label, addText, placeholder, invalid, testIds }: Props) {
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
      <input type="hidden" name={name} value={items.join("\n")} data-testid={testIds?.value} />
      {items.map((x) => (
        <span key={x} className={s.chip}>
          {x}
          <button type="button" className={s.chipX} aria-label={t("settingsCompany.removeItem", { name: x })} onClick={() => setItems(items.filter((y) => y !== x))}>×</button>
        </span>
      ))}
      {draft === null ? (
        <button type="button" className={s.dashed} aria-label={addText ? undefined : label} onClick={() => setDraft("")} data-testid={testIds?.add}>{addText ?? "+"}</button>
      ) : (
        <input className={`${s.input} ${s.chipInput}`} autoFocus value={draft} placeholder={placeholder} aria-label={label} aria-invalid={invalid || undefined}
          onChange={(e) => setDraft(e.target.value)} onBlur={add}
          onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); add(); }
            if (e.key === "Escape") { e.stopPropagation(); setDraft(null); } // the word only, not the drawer around it
          }} />
      )}
    </div>
  );
}
