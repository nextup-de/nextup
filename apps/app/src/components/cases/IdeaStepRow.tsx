"use client";
import { useState } from "react";
import { useAct, useViewer, useWorkspace } from "@/components/workspace/contexts";
import type { EventPayload } from "@/features/cases/events";
import type { ReducedCase } from "@/features/cases/reducer";
import { stepAnswerer, type CaseStep } from "@/features/cases/steps";
import { useFormat, useT } from "@/i18n/client";
import styles from "./IdeaSteps.module.css";

type Said = { id: string; by: string; text: string; day: number };
type RowProps = {
  c: ReducedCase; st: CaseStep; open: boolean; onChat: () => void; said: Said[];
  may: (type: string, payload: EventPayload) => boolean; send: (type: string, payload: EventPayload, go: () => void) => boolean;
};

export function IdeaStepRow({ c, st, open, onChat, said, may, send }: RowProps) {
  const { f } = useWorkspace();
  const { actorUserId } = useViewer();
  const act = useAct();
  const t = useT();
  const fmt = useFormat();
  const [answering, setAnswering] = useState<"yes" | "no" | "done" | null>(null);
  const [text, setText] = useState("");
  const [line, setLine] = useState("");
  const name = st.to || c.from;
  const title = st.kind === "approval" ? (st.amountEur !== null ? t("inbox.stepsFunding", { amount: fmt.euro(st.amountEur) }) : t("inbox.stepsApproval", { name }))
    : st.kind === "check" ? t("inbox.stepsCheck", { name })
    : st.kind === "ask" ? t("inbox.stepsAsk", { name })
    : st.kind === "trial" ? t("inbox.stepsTrial", { name: st.title })
    : st.title;
  const a = st.answer;
  const quote = (s: string) => (s ? ` · “${s}”` : "");
  const sub = a === null
    ? [t("inbox.stepsAsked", { name, date: f(st.day) }), st.kind === "trial" && st.endDay !== null ? t("inbox.stepsUntil", { date: f(st.endDay) }) : "", st.reminded.length ? t("inbox.stepsReminded", { date: f(st.reminded[st.reminded.length - 1]) }) : ""].filter(Boolean).join(" · ") + (st.kind !== "approval" && st.kind !== "trial" && st.title ? quote(st.title) : "")
    : (a.answer === "yes" ? t("inbox.stepsYes", { date: f(a.day) }) : a.answer === "no" ? t("inbox.stepsNo", { date: f(a.day) }) : t("inbox.stepsDone", { date: f(a.day) })) + quote(a.text);
  const state = a === null ? "open" : a.answer === "no" ? "no" : "done";
  const mine = actorUserId !== null && stepAnswerer(st) === actorUserId;
  const answerAs = (answer: "yes" | "no" | "done", body: string) => {
    const p: EventPayload = { stepId: st.id, stepAnswer: answer, ...(body.trim() ? { text: body.trim() } : {}) };
    if (send("case.step.answered", p, () => act.answerStep(c.id, st.id, answer, body))) { setAnswering(null); setText(""); }
  };
  // An approval answers at once with yes; a no, a question's answer and a trial's result need their text first.
  const needsText = (answer: "yes" | "no" | "done") => answer === "no" || (answer === "done" && (st.kind === "ask" || st.kind === "trial" || st.kind === "check"));
  const pick = (answer: "yes" | "no" | "done") => (needsText(answer) ? setAnswering(answer) : answerAs(answer, ""));
  // Nobody reminds themselves: the person the step asks answers it instead.
  const remind = !mine && may("case.step.reminded", { stepId: st.id });
  const remove = may("case.step.removed", { stepId: st.id });

  return (
    <li className={styles.row} data-state={state} data-testid="step-row" data-kind={st.kind}>
      <span className={styles.mark} data-state={state} aria-hidden="true">{state === "done" ? "✓" : state === "no" ? "✕" : ""}</span>
      <span className={styles.main}>
        <span className={styles.name}>{title}</span>
        <span className={styles.sub}>{sub}</span>
      </span>
      <span className={styles.tools}>
        {mine && st.kind === "approval" && a?.answer !== "yes" && <button type="button" className={styles.btn} data-tone="primary" onClick={() => pick("yes")} data-testid="step-approve">{t("inbox.stepsApprove")}</button>}
        {mine && st.kind === "approval" && a?.answer !== "no" && <button type="button" className={styles.btn} onClick={() => pick("no")} data-testid="step-refuse">{t("inbox.stepsNotApprove")}</button>}
        {mine && st.kind !== "approval" && a === null && <button type="button" className={styles.btn} data-tone="primary" onClick={() => pick("done")} data-testid="step-done">{t("inbox.stepsMarkDone")}</button>}
        {remind && <button type="button" className={styles.btn} onClick={() => send("case.step.reminded", { stepId: st.id }, () => act.remindStep(c.id, st.id))} data-testid="step-remind">{t("inbox.stepsRemind")}</button>}
        <button type="button" className={styles.btn} onClick={onChat} aria-expanded={open} data-testid="step-chat">
          {open ? t("inbox.stepsChatClose") : t("inbox.stepsChat")}
          {said.length > 0 && <span className={styles.badge}>{said.length}</span>}
        </button>
        {remove && <button type="button" className={styles.link} onClick={() => send("case.step.removed", { stepId: st.id }, () => act.removeStep(c.id, st.id))} data-testid="step-remove">{t("inbox.stepsRemove")}</button>}
      </span>
      {answering !== null && (
        <form className={styles.form} onSubmit={(e) => { e.preventDefault(); answerAs(answering, text); }}>
          <label className={styles.label} htmlFor={"answer-" + st.id}>{answering === "no" ? t("inbox.stepsWhyNot") : st.kind === "trial" ? t("inbox.stepsResult") : t("inbox.stepsAnswer")}</label>
          <textarea id={"answer-" + st.id} className={styles.field} rows={2} value={text} onChange={(e) => setText(e.target.value)} data-testid="step-answer-text" />
          <span className={styles.formTools}>
            <button type="submit" className={styles.btn} data-tone="primary" disabled={needsText(answering) && !text.trim()} data-testid="step-answer-send">{answering === "no" ? t("inbox.stepsNotApprove") : t("inbox.stepsMarkDone")}</button>
            <button type="button" className={styles.link} onClick={() => setAnswering(null)}>{t("inbox.stepsCancel")}</button>
          </span>
        </form>
      )}
      {open && (
        <div className={styles.chat}>
          {said.length === 0 ? <p className={styles.sub}>{t("inbox.stepsChatEmpty")}</p> : said.map((m) => (
            <p key={m.id} className={styles.say}><span className={styles.sayBy}>{m.by}</span> {m.text} <span className={styles.sub}>{f(m.day)}</span></p>
          ))}
          <form className={styles.chatForm} onSubmit={(e) => { e.preventDefault(); const body = line.trim(); if (body && send("case.commented", { text: body, stepId: st.id }, () => act.stepComment(c.id, st.id, body))) setLine(""); }}>
            <input className={styles.field} value={line} onChange={(e) => setLine(e.target.value)} aria-label={t("inbox.stepsChatSay", { name })} placeholder={t("inbox.stepsChatSay", { name })} />
            <button type="submit" className={styles.btn} disabled={!line.trim()}>{t("inbox.stepsSend")}</button>
          </form>
        </div>
      )}
    </li>
  );
}
