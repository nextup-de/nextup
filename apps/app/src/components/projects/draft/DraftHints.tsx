"use client";
// The idea's own first steps, to put on the board; the template's steps are listed in its card, not again.
import { useAct } from "@/components/workspace/contexts";
import type { ReducedProject } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import { useSend } from "../parts";
import styles from "./Draft.module.css";

export function DraftHints({ p, hints }: { p: ReducedProject; hints: readonly { text: string }[] }) {
  const act = useAct();
  const send = useSend(p);
  const t = useT();
  const add = (text: string) => send("project.step.added", { stepId: "probe", text }, () => act.project.addStep(p.id, text));
  return (
    <section className={styles.section} aria-labelledby={"steps-" + p.id}>
      <h2 id={"steps-" + p.id} className={styles.h2}>{t("projectDraft.hintsTitle")}</h2>
      <ul className={styles.list}>
        {hints.map((h) => (
          <li key={h.text} className={styles.row}>
            <span className={styles.grow}>{h.text}</span>
            <button type="button" className="nh-btn nh-btn-ghost nh-btn-sm" onClick={() => add(h.text)}>{t("projectDraft.hintsAdd")}</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
