"use client";
// Under the List: a step typed in place.
import { useState } from "react";
import { useT } from "@/i18n/client";
import styles from "./List.module.css";

/** `onAdd` returns false when the step was refused; the text then stays in the field. */
export function AddStepRow({ onAdd }: { onAdd: (text: string) => boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const close = () => { setOpen(false); setText(""); };
  if (!open) return <button type="button" className={styles.addStep} onClick={() => setOpen(true)}>+ {t("projectSteps.addStep")}</button>;
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (text.trim() && onAdd(text.trim())) setText("");
  };
  return (
    <form className={styles.composer} onSubmit={submit} onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); close(); } }}>
      <input
        className="nh-input" autoFocus maxLength={500} aria-label={t("projectSteps.stepTitle")} placeholder={t("projectSteps.stepTitle")}
        value={text} onChange={(e) => setText(e.target.value)}
      />
      <button type="submit" className="nh-btn nh-btn-primary nh-btn-sm" disabled={!text.trim()}>{t("projectSteps.add")}</button>
      <button type="button" className={styles.cell} onClick={close}>{t("projectSteps.cancel")}</button>
      <small>{t("projectSteps.enterAdd")}</small>
    </form>
  );
}
