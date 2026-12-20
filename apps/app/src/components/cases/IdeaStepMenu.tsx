"use client";
import type { ReducedCase } from "@/features/cases/reducer";
import type { StepKind } from "@/features/cases/steps";
import { useT } from "@/i18n/client";
import { KINDS, KIND_KEY, KIND_SUB } from "./stepKinds";
import styles from "./IdeaSteps.module.css";

/** The short menu a step is added from: approval or funding, a check with someone, a question to the raiser, a trial, its own step. */
export function IdeaStepMenu({ c, onPick, onCancel }: { c: ReducedCase; onPick: (k: StepKind) => void; onCancel: () => void }) {
  const t = useT();
  return (
    <li className={styles.menu} role="menu" aria-label={t("inbox.stepsAdd")}>
      {KINDS.map((k) => (
        <button key={k} type="button" role="menuitem" className={styles.kind} onClick={() => onPick(k)} data-testid={"step-kind-" + k}>
          <span className={styles.kindIcon} aria-hidden="true">{k === "approval" ? "€" : k === "check" ? "?" : k === "ask" ? "✉" : k === "trial" ? "▷" : "+"}</span>
          <span className={styles.main}>
            <span className={styles.name}>{k === "ask" ? t("inbox.stepsKindAsk", { name: c.from }) : t(KIND_KEY[k])}</span>
            <span className={styles.sub}>{t(KIND_SUB[k])}</span>
          </span>
        </button>
      ))}
      <button type="button" className={styles.link} onClick={onCancel}>{t("inbox.stepsCancel")}</button>
    </li>
  );
}
