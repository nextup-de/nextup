"use client";
import { useDemo, useSheet } from "@/components/dashboard/DemoProvider";
import { Btn } from "@/components/dashboard/shared/primitives";
import { useT } from "@/i18n/client";
import { PersonFace } from "@/components/ui/elements";
import styles from "./InputSheet.module.css";

export type Option = { id: string; label: string; sub: string };

/** `eyebrow` names the move and is the sheet's heading; `title` is shown only where it is what the sheet is about (the question to
 *  answer, an idea opened from elsewhere), never a case's title again; `sub` is one line of fact, or empty. */
export type Model = {
  eyebrow: string; title: string; sub: string;
  options?: Option[]; peopleNames?: string[]; extra?: React.ReactNode;
  textLabel?: string; placeholder?: string;
  ok: boolean; primaryLabel: string; primaryKind: "primary" | "accent";
  onConfirm: () => void;
};

/** The shared sheet drawn from its model: the move as heading, then options, people or a line of text, and the actions. */
export function ModelSheet({ m }: { m: Model }) {
  const t = useT();
  const { patchSheet, closeSheet } = useDemo();
  const sheet = useSheet();
  if (!sheet) return null;

  return (
    <>
      <div className={styles.backdrop} onClick={closeSheet} />
      <div className={styles.sheet} role="dialog" aria-modal="true" aria-label={m.eyebrow}>
        <h2 className={styles.title}>{m.eyebrow}</h2>
        {m.title ? <div className={styles.lead}>{m.title}</div> : null}
        {m.sub ? <div className={styles.sub}>{m.sub}</div> : null}

        {m.extra}

        {m.options && (
          <div className={styles.options}>
            {m.options.map((o) => (
              <button key={o.id} type="button" className={styles.option} data-on={sheet.picked === o.id ? "true" : undefined} onClick={() => patchSheet({ picked: o.id })}>
                <div className={styles.optionLabel}>{o.label}</div>
                <div className={styles.optionSub}>{o.sub}</div>
              </button>
            ))}
          </div>
        )}

        {m.peopleNames && (
          <div className={styles.people}>
            {m.peopleNames.map((n) => {
              const on = sheet.people.includes(n);
              return (
                <button key={n} type="button" className={styles.person} data-on={on ? "true" : undefined}
                  onClick={() => patchSheet({ people: on ? sheet.people.filter((x) => x !== n) : sheet.people.concat([n]) })}>
                  <PersonFace name={n} size="sm" />{n}
                </button>
              );
            })}
          </div>
        )}

        {m.textLabel && (
          <>
            <div className={styles.textLabel}>{m.textLabel}</div>
            <textarea className={styles.textarea} value={sheet.text} onChange={(e) => patchSheet({ text: e.target.value })} rows={2} placeholder={m.placeholder} />
          </>
        )}

        <div className={styles.actions}>
          <Btn kind={m.ok ? m.primaryKind : "disabled"} onClick={m.onConfirm}>{m.primaryLabel}</Btn>
          <Btn fixed onClick={closeSheet}>{t("shell.cancel")}</Btn>
        </div>
      </div>
    </>
  );
}
