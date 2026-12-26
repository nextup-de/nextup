"use client";
// One question of the form being built (FormBuilder): its label, its options for a choice, and its tools when selected.
import { newId } from "@/features/cases/events";
import { builderReducer, FAKE_TEXT, FORM_LIMITS } from "@/features/projects/form-builder";
import type { FormField } from "@/features/projects/types";
import type { useText } from "./useText";
import styles from "./Builder.module.css";

type QuestionProps = {
  f: FormField; at: number; last: number; readOnly: boolean; selected: boolean; full: boolean;
  text: ReturnType<typeof useText>; select: () => void; dispatch: (a: Parameters<typeof builderReducer>[1]) => void;
};

export function Question({ f, at, last, readOnly, selected, full, text, select, dispatch }: QuestionProps) {
  const label = f.label || text("labelPlaceholder");
  return (
    <div className={styles.question} data-selected={selected} data-readonly={readOnly} onClick={readOnly ? undefined : select}>
      {selected ? (
        <input className="nh-input" autoFocus maxLength={FORM_LIMITS.label} value={f.label} placeholder={text("labelPlaceholder")} aria-label={text("labelPlaceholder")} onChange={(e) => dispatch({ type: "label", id: f.id, value: e.target.value })} />
      ) : (
        <span className={styles.questionLabel}>{label}{f.required && <span className={styles.star} aria-hidden="true"> *</span>}</span>
      )}
      {f.kind === "choice" && (selected ? (
        <ul className={styles.options} aria-label={text("options")}>
          {(f.options ?? []).map((o, i) => (
            <li key={i} className={styles.option}>
              <input className="nh-input" maxLength={FORM_LIMITS.option} value={o} placeholder={text("optionPlaceholder", { number: i + 1 })} aria-label={text("optionPlaceholder", { number: i + 1 })} onChange={(e) => dispatch({ type: "option", id: f.id, index: i, value: e.target.value })} />
              <button type="button" className={styles.tool} disabled={(f.options?.length ?? 0) <= FORM_LIMITS.optionsMin} onClick={() => dispatch({ type: "removeOption", id: f.id, index: i })}>{text("removeOption")}</button>
            </li>
          ))}
          <li><button type="button" className={styles.tool} disabled={(f.options?.length ?? 0) >= FORM_LIMITS.optionsMax} onClick={() => dispatch({ type: "addOption", id: f.id })}>{text("addOption")}</button></li>
        </ul>
      ) : <span className={styles.fake}>{(f.options ?? []).filter(Boolean).join(" · ") || text(FAKE_TEXT.choice)}</span>)}
      {f.kind !== "choice" && <span className={styles.fake}>{text(FAKE_TEXT[f.kind])}</span>}
      {selected && (
        <div className={styles.tools}>
          <label className={styles.check}><input type="checkbox" checked={f.required} onChange={(e) => dispatch({ type: "required", id: f.id, value: e.target.checked })} />{text("required")}</label>
          <button type="button" className={styles.tool} disabled={at === 0} onClick={() => dispatch({ type: "move", id: f.id, by: -1 })}>{text("moveUp")}</button>
          <button type="button" className={styles.tool} disabled={at === last} onClick={() => dispatch({ type: "move", id: f.id, by: 1 })}>{text("moveDown")}</button>
          <button type="button" className={styles.tool} disabled={full} onClick={() => dispatch({ type: "duplicate", id: f.id, newId: newId("q") })}>{text("duplicate")}</button>
          <button type="button" className={styles.tool} data-danger="true" onClick={() => dispatch({ type: "remove", id: f.id })}>{text("remove")}</button>
        </div>
      )}
    </div>
  );
}
