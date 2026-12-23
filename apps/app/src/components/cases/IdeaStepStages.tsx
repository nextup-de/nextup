"use client";
import { useWorkspace } from "@/components/workspace/contexts";
import type { ReducedCase } from "@/features/cases/reducer";
import type { CaseStep } from "@/features/cases/steps";
import { useT } from "@/i18n/client";
import { KIND_KEY } from "./stepKinds";
import styles from "./IdeaSteps.module.css";

export function IdeaStepStages({ c, steps, done }: { c: ReducedCase; steps: CaseStep[]; done: number }) {
  const { f } = useWorkspace();
  const t = useT();
  // The idea's way as one line (Paper 38LY-0): raised, the steps as one stage, the decision with its date.
  const waitingOn = steps.find((s) => s.answer === null || s.answer.answer === "no");
  const stepName = (st: CaseStep) => st.kind === "approval" ? (st.amountEur !== null ? t("inbox.stageFunding") : t("inbox.stepsKindApproval")) : st.kind === "own" || st.kind === "trial" ? st.title : t(KIND_KEY[st.kind], { name: c.from });
  const stages: { key: string; label: string; sub: string; state: "done" | "now" | "next" }[] = [
    { key: "raised", label: t("inbox.stageRaised"), sub: `${f(c.raisedDay)} · ${c.from}`, state: "done" },
    ...(steps.length > 0 ? [{
      key: "steps", label: waitingOn ? stepName(waitingOn) : t("inbox.stepsTitle"),
      sub: waitingOn ? (waitingOn.answer?.answer === "no" ? t("inbox.stageSaidNo", { name: waitingOn.to }) : t("inbox.stageWaiting", { name: waitingOn.to || c.from })) : t("inbox.stepsCount", { done, n: steps.length }),
      state: waitingOn ? "now" as const : "done" as const,
    }] : []),
    { key: "decision", label: t("inbox.stageDecision"), sub: t("inbox.stageDue", { date: f(c.dueDay) }), state: steps.length > 0 && !waitingOn ? "now" : "next" },
  ];
  return (
    <ol className={styles.stages} aria-label={t("inbox.stageLine")}>
      {stages.map((s) => (
        <li key={s.key} className={styles.stage} data-state={s.state} data-testid={"idea-stage-" + s.key}>
          <span className={styles.stageBar} aria-hidden="true">{s.state === "done" ? "✓" : ""}</span>
          <span className={styles.stageName}>{s.label}</span>
          <span className={styles.stageSub}>{s.sub}</span>
        </li>
      ))}
    </ol>
  );
}
