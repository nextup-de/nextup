"use client";
import { useState } from "react";
import type { EventPayload } from "@/features/cases/events";
import type { ReducedCase } from "@/features/cases/reducer";
import type { StepKind } from "@/features/cases/steps";
import { useT } from "@/i18n/client";
import { KIND_KEY } from "./stepKinds";
import styles from "./IdeaSteps.module.css";

type AddProps = {
  c: ReducedCase; kind: StepKind; people: { userId: string; name: string }[]; today: number; f: (day: number) => string;
  onCancel: () => void; onAdd: (p: EventPayload) => void; dayOf: (iso: string) => number | null;
};

export function IdeaStepAdd({ c, kind, people, onCancel, onAdd, dayOf }: AddProps) {
  const t = useT();
  const [who, setWho] = useState("");
  const [what, setWhat] = useState("");
  const [amount, setAmount] = useState("");
  const [end, setEnd] = useState("");
  const person = people.find((p) => p.userId === who);
  const needsWho = kind === "approval" || kind === "check" || kind === "trial";
  const label = kind === "check" ? "inbox.stepsWhatCheck" : kind === "ask" ? "inbox.stepsWhatAsk" : kind === "trial" ? "inbox.stepsWhatTrial" : kind === "own" ? "inbox.stepsWhatOwn" : null;
  const submit = () => {
    const eur = amount.trim() === "" ? null : Math.floor(Number(amount));
    const endDay = end ? dayOf(end) : null;
    onAdd({
      stepKind: kind,
      ...(what.trim() ? { title: what.trim() } : {}),
      ...(kind === "ask" ? { toUserId: c.fromUserId, to: c.from } : person ? { toUserId: person.userId, to: person.name } : {}),
      ...(kind === "approval" && eur !== null && Number.isFinite(eur) ? { amountEur: eur } : {}),
      ...(kind === "trial" && endDay !== null ? { endDay } : {}),
    });
  };
  return (
    <li className={styles.add}>
      <form className={styles.form} onSubmit={(e) => { e.preventDefault(); submit(); }} data-testid="step-form" data-kind={kind}>
        <p className={styles.name}>{kind === "ask" ? t("inbox.stepsKindAsk", { name: c.from }) : t(KIND_KEY[kind])}</p>
        {needsWho && (
          <>
            <label className={styles.label} htmlFor="step-who">{t("inbox.stepsWho")}</label>
            <select id="step-who" className={styles.field} value={who} onChange={(e) => setWho(e.target.value)} data-testid="step-who">
              <option value="">{t("inbox.stepsPick")}</option>
              {people.filter((p) => p.userId !== c.fromUserId || kind !== "approval").map((p) => <option key={p.userId} value={p.userId}>{p.name}</option>)}
            </select>
          </>
        )}
        {label && (
          <>
            <label className={styles.label} htmlFor="step-what">{t(label)}</label>
            <input id="step-what" className={styles.field} value={what} onChange={(e) => setWhat(e.target.value)} maxLength={200} data-testid="step-what" />
          </>
        )}
        {kind === "approval" && (
          <>
            <label className={styles.label} htmlFor="step-amount">{t("inbox.stepsAmount")}</label>
            <input id="step-amount" className={styles.field} inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9]/g, ""))} data-testid="step-amount" />
          </>
        )}
        {kind === "trial" && (
          <>
            <label className={styles.label} htmlFor="step-end">{t("inbox.stepsEnd")}</label>
            <input id="step-end" className={styles.field} type="date" value={end} onChange={(e) => setEnd(e.target.value)} data-testid="step-end" />
          </>
        )}
        <span className={styles.formTools}>
          <button type="submit" className={styles.btn} data-tone="primary" disabled={needsWho && !who} data-testid="step-add-send">{t("inbox.stepsAddSend")}</button>
          <button type="button" className={styles.link} onClick={onCancel}>{t("inbox.stepsCancel")}</button>
        </span>
      </form>
    </li>
  );
}
