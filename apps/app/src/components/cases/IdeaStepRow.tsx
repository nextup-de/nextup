"use client";
// One step on an idea's page: what it is, where it stands, the buttons for whoever may use them, the form of an answer that needs words, and its chat.
import { useState } from "react";
import { useAct, useViewer, useWorkspace } from "@/components/workspace/contexts";
import type { EventPayload } from "@/features/cases/events";
import type { ReducedCase } from "@/features/cases/reducer";
import { stepAnswerer, type CaseStep, type StepAnswer } from "@/features/cases/steps";
import { useFormat, useT } from "@/i18n/client";
import { stepStanding, stepTitle } from "./ideaStepWords";
import styles from "./IdeaSteps.module.css";

type Said = { id: string; by: string; text: string; day: number };
type RowProps = {
  c: ReducedCase; st: CaseStep; open: boolean; onChat: () => void; said: Said[];
  may: (type: string, payload: EventPayload) => boolean; send: (type: string, payload: EventPayload, go: () => void) => boolean;
};

/** An approval answers at once with yes; a no, a question's answer and a trial's result need their text first. */
const needsText = (st: CaseStep, answer: StepAnswer) =>
  answer === "no" || (answer === "done" && (st.kind === "ask" || st.kind === "trial" || st.kind === "check"));

export function IdeaStepRow({ c, st, open, onChat, said, may, send }: RowProps) {
  const { f } = useWorkspace();
  const { actorUserId } = useViewer();
  const act = useAct();
  const t = useT();
  const fmt = useFormat();
  // What is typed is kept here, not in the form and the chat: closing either does not lose it.
  const [answering, setAnswering] = useState<StepAnswer | null>(null);
  const [text, setText] = useState("");
  const [line, setLine] = useState("");
  const name = st.to || c.from;
  const words = { t, fmt, f };
  const state = st.answer === null ? "open" : st.answer.answer === "no" ? "no" : "done";
  const mine = actorUserId !== null && stepAnswerer(st) === actorUserId;
  const answerAs = (answer: StepAnswer, body: string) => {
    const p: EventPayload = { stepId: st.id, stepAnswer: answer, ...(body.trim() ? { text: body.trim() } : {}) };
    if (send("case.step.answered", p, () => act.answerStep(c.id, st.id, answer, body))) { setAnswering(null); setText(""); }
  };
  const pick = (answer: StepAnswer) => (needsText(st, answer) ? setAnswering(answer) : answerAs(answer, ""));
  // Nobody reminds themselves: the person the step asks answers it instead.
  const remind = !mine && may("case.step.reminded", { stepId: st.id });
  const remove = may("case.step.removed", { stepId: st.id });
  const sendLine = () => {
    const body = line.trim();
    if (body && send("case.commented", { text: body, stepId: st.id }, () => act.stepComment(c.id, st.id, body))) setLine("");
  };

  return (
    <li className={styles.row} data-state={state} data-testid="step-row" data-kind={st.kind}>
      <span className={styles.mark} data-state={state} aria-hidden="true">{{ done: "✓", no: "✕", open: "" }[state]}</span>
      <span className={styles.main}>
        <span className={styles.name}>{stepTitle(st, name, words)}</span>
        <span className={styles.sub}>{stepStanding(st, name, words)}</span>
      </span>
      <span className={styles.tools}>
        {mine && <AnswerButtons st={st} pick={pick} />}
        {remind && (
          <button type="button" className={styles.btn} data-testid="step-remind"
            onClick={() => send("case.step.reminded", { stepId: st.id }, () => act.remindStep(c.id, st.id))}>{t("inbox.stepsRemind")}</button>
        )}
        <button type="button" className={styles.btn} onClick={onChat} aria-expanded={open} data-testid="step-chat">
          {open ? t("inbox.stepsChatClose") : t("inbox.stepsChat")}
          {said.length > 0 && <span className={styles.badge}>{said.length}</span>}
        </button>
        {remove && (
          <button type="button" className={styles.link} data-testid="step-remove"
            onClick={() => send("case.step.removed", { stepId: st.id }, () => act.removeStep(c.id, st.id))}>{t("inbox.stepsRemove")}</button>
        )}
      </span>
      {answering !== null && (
        <AnswerForm st={st} answer={answering} text={text} setText={setText} onSend={() => answerAs(answering, text)} onCancel={() => setAnswering(null)} />
      )}
      {open && <StepChat said={said} name={name} line={line} setLine={setLine} onSend={sendLine} />}
    </li>
  );
}

/** For the person the step asks: yes and no on an approval, also to change the answer; done on every other step until it is. */
function AnswerButtons({ st, pick }: { st: CaseStep; pick: (answer: StepAnswer) => void }) {
  const t = useT();
  const given = st.answer?.answer;
  if (st.kind !== "approval") {
    if (given) return null;
    return (
      <button type="button" className={styles.btn} data-tone="primary" onClick={() => pick("done")} data-testid="step-done">
        {t("inbox.stepsMarkDone")}
      </button>
    );
  }
  return (
    <>
      {given !== "yes" && (
        <button type="button" className={styles.btn} data-tone="primary" onClick={() => pick("yes")} data-testid="step-approve">
          {t("inbox.stepsApprove")}
        </button>
      )}
      {given !== "no" && (
        <button type="button" className={styles.btn} onClick={() => pick("no")} data-testid="step-refuse">{t("inbox.stepsNotApprove")}</button>
      )}
    </>
  );
}

function AnswerForm({ st, answer, text, setText, onSend, onCancel }: {
  st: CaseStep; answer: StepAnswer; text: string; setText: (v: string) => void; onSend: () => void; onCancel: () => void;
}) {
  const t = useT();
  const id = "answer-" + st.id;
  const label = answer === "no" ? "inbox.stepsWhyNot" : st.kind === "trial" ? "inbox.stepsResult" : "inbox.stepsAnswer";
  return (
    <form className={styles.form} onSubmit={(e) => { e.preventDefault(); onSend(); }}>
      <label className={styles.label} htmlFor={id}>{t(label)}</label>
      <textarea id={id} className={styles.field} rows={2} value={text} onChange={(e) => setText(e.target.value)} data-testid="step-answer-text" />
      <span className={styles.formTools}>
        <button type="submit" className={styles.btn} data-tone="primary" disabled={needsText(st, answer) && !text.trim()} data-testid="step-answer-send">
          {t(answer === "no" ? "inbox.stepsNotApprove" : "inbox.stepsMarkDone")}
        </button>
        <button type="button" className={styles.link} onClick={onCancel}>{t("inbox.stepsCancel")}</button>
      </span>
    </form>
  );
}

function StepChat({ said, name, line, setLine, onSend }: {
  said: Said[]; name: string; line: string; setLine: (v: string) => void; onSend: () => void;
}) {
  const { f } = useWorkspace();
  const t = useT();
  return (
    <div className={styles.chat}>
      {said.length === 0 ? <p className={styles.sub}>{t("inbox.stepsChatEmpty")}</p> : said.map((m) => (
        <p key={m.id} className={styles.say}><span className={styles.sayBy}>{m.by}</span> {m.text} <span className={styles.sub}>{f(m.day)}</span></p>
      ))}
      <form className={styles.chatForm} onSubmit={(e) => { e.preventDefault(); onSend(); }}>
        <input className={styles.field} value={line} onChange={(e) => setLine(e.target.value)}
          aria-label={t("inbox.stepsChatSay", { name })} placeholder={t("inbox.stepsChatSay", { name })} />
        <button type="submit" className={styles.btn} disabled={!line.trim()}>{t("inbox.stepsSend")}</button>
      </form>
    </div>
  );
}
