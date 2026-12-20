"use client";
// The company form's principles.
import { useState } from "react";
import { useT } from "@/i18n/client";
import s from "./settings.module.css";

/** Principles as chips; the form still sends them one per line. */
export function Principles({ initial, invalid }: { initial: string[]; invalid: boolean }) {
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
      <input type="hidden" name="principles" value={items.join("\n")} data-testid="settings-company-principles" />
      {items.map((p) => (
        <span key={p} className={s.chip}>
          {p}
          <button type="button" className={s.chipX} aria-label={t("settingsCompany.removeItem", { name: p })} onClick={() => setItems(items.filter((x) => x !== p))}>×</button>
        </span>
      ))}
      {draft === null ? (
        <button type="button" className={s.dashed} onClick={() => setDraft("")} data-testid="settings-company-principle-add">{t("settingsCompany.addPrinciple")}</button>
      ) : (
        <input
          className={`${s.input} ${s.chipInput}`}
          autoFocus
          value={draft}
          placeholder={t("settingsCompany.newPrinciple")}
          aria-label={t("settingsCompany.newPrinciple")}
          aria-invalid={invalid || undefined}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={add}
          onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); add(); }
            if (e.key === "Escape") setDraft(null);
          }}
        />
      )}
    </div>
  );
}
