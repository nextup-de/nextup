"use client";
// The keywords of a route as chips (routing drawer and the setup's routes step).
import { useState } from "react";
import { useT } from "@/i18n/client";
import { splitWords } from "./routingForm";
import s from "./settings.module.css";

/** Keywords as chips. A comma or Enter makes a chip; the form sends the chips plus what is still typed. */
export function KeywordInput({ initial, invalid }: { initial: string[]; invalid: boolean }) {
  const t = useT();
  const [words, setWords] = useState(initial);
  const [draft, setDraft] = useState("");
  const commit = (v: string) => {
    const next = splitWords(v).filter((w) => !words.includes(w));
    if (next.length) setWords([...words, ...next]);
    setDraft("");
  };
  return (
    <div className={s.words} data-invalid={invalid || undefined}>
      <input type="hidden" name="keywords" value={[...words, ...splitWords(draft)].join(",")} />
      {words.map((w) => (
        <span key={w} className={s.chip}>
          {w}
          <button type="button" className={s.chipX} aria-label={t("settingsCompany.removeItem", { name: w })} onClick={() => setWords(words.filter((x) => x !== w))}>×</button>
        </span>
      ))}
      <input
        className={s.wordInput}
        value={draft}
        placeholder={t("settingsOrg.addWord")}
        aria-label={t("settingsOrg.keywords")}
        data-testid="settings-routing-keywords"
        onChange={(e) => (e.target.value.endsWith(",") ? commit(e.target.value) : setDraft(e.target.value))}
        onBlur={() => draft && commit(draft)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && draft) { e.preventDefault(); commit(draft); }
          if (e.key === "Backspace" && !draft && words.length) setWords(words.slice(0, -1));
        }}
      />
    </div>
  );
}
