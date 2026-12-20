"use client";
// A checklist page: tick an item, remove it, add the next one.
import { useState } from "react";
import { useT } from "@/i18n/client";
import type { PagePart } from "./CustomPageView";
import s from "./CustomPageView.module.css";

export function PageChecklist({ page, editor, save }: PagePart) {
  const t = useT();
  const [draft, setDraft] = useState("");
  const add = () => {
    if (!draft.trim()) return;
    save({ items: [...page.items, { id: "i" + Date.now().toString(36), text: draft.trim(), done: false }] });
    setDraft("");
  };
  return (
    <div className={s.list}>
      {page.items.map((it) => (
        <label key={it.id} className={s.check} data-done={it.done}>
          <input type="checkbox" checked={it.done} disabled={!editor} onChange={() => save({ items: page.items.map((x) => (x.id === it.id ? { ...x, done: !x.done } : x)) })} />
          <span className={s.checkText}>{it.text}</span>
          {editor && (
            <button type="button" className={s.x} aria-label={t("projects.pgRemoveItem", { item: it.text })} onClick={(e) => { e.preventDefault(); save({ items: page.items.filter((x) => x.id !== it.id) }); }}>×</button>
          )}
        </label>
      ))}
      {!editor && !page.items.length && <p className={s.empty}>{t("projects.pgEmpty")}</p>}
      {editor && (
        <form className={s.addRow} onSubmit={(e) => { e.preventDefault(); add(); }}>
          <input className={s.input} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t("projects.pgItem")} aria-label={t("projects.pgItem")} />
          <button type="submit" className="nh-btn nh-btn-ghost nh-btn-sm" disabled={!draft.trim()}>{t("projects.pgAddItem")}</button>
        </form>
      )}
    </div>
  );
}
