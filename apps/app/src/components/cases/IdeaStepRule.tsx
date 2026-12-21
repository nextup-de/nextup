"use client";
import { useDemo } from "@/components/dashboard/DemoProvider";
import type { EventPayload } from "@/features/cases/events";
import type { ReducedCase } from "@/features/cases/reducer";
import type { missingRuleApprovals } from "@/features/cases/rule-steps";
import { useFormat, useT } from "@/i18n/client";
import styles from "./IdeaSteps.module.css";

type Props = {
  c: ReducedCase;
  a: ReturnType<typeof missingRuleApprovals>[number];
  send: (type: string, payload: EventPayload, go: () => void) => boolean;
};

/** An approval the company's rules ask for, offered as a step until it is one. */
export function IdeaStepRule({ c, a, send }: Props) {
  const { act } = useDemo();
  const t = useT();
  const fmt = useFormat();
  return (
    <li className={styles.row} data-state="rule" data-testid="step-rule">
      <span className={styles.mark} data-state="open" aria-hidden="true" />
      <span className={styles.main}>
        <span className={styles.name}>{a.amountEur !== null ? t("inbox.stepsFunding", { amount: fmt.euro(a.amountEur) }) : t("inbox.stepsApproval", { name: a.name })}</span>
        <span className={styles.sub}>{t("inbox.stepsRule", { name: a.name })}</span>
      </span>
      <span className={styles.tools}>
        <button type="button" className={styles.btn} onClick={() => { const p: EventPayload = { stepKind: "approval", toUserId: a.userId, to: a.name, ...(a.amountEur !== null ? { amountEur: a.amountEur } : {}) }; send("case.step.added", p, () => act.addStep(c.id, p)); }}>{t("inbox.stepsRuleAdd")}</button>
      </span>
    </li>
  );
}
