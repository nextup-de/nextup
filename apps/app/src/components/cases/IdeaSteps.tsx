"use client";
// "Before you decide" on an idea's page (Paper "KEEP · Inbox idea · steps open" and "· add a step"; Kevin, 30 Nov 2026, nextup#1046): the
// steps the desk asked before its yes, each with its state, its own chat, a reminder and, for the person it asks, the answer. The desk adds
// a step from a short menu (approval or funding, a check with someone, a question to the raiser, a trial, its own step), and the approvals
// the company's rules ask for are offered until they are steps. Who may do what is asked of the rights code (features/cases/permissions.ts).
import { useState } from "react";
import { useDemo } from "@/components/dashboard/DemoProvider";
import { initialsOf } from "@/components/dashboard/leader/IdeaParts";
import { actorOf, peopleOf } from "@/components/projects/parts";
import { backFrom, type BackFrom } from "@/features/cases/back";
import type { EventPayload } from "@/features/cases/events";
import { mayAppend } from "@/features/cases/permissions";
import type { ReducedCase } from "@/features/cases/reducer";
import { missingRuleApprovals, onStepsWay } from "@/features/cases/rule-steps";
import { dayOfDate } from "@/features/cases/sheets";
import { currentSteps, stepAnswerer, type CaseStep, type StepKind } from "@/features/cases/steps";
import { useFormat, useLocale, useT } from "@/i18n/client";
import { avatarTone } from "@/lib/avatar";
import styles from "./IdeaSteps.module.css";

const KINDS: readonly StepKind[] = ["approval", "check", "ask", "trial", "own"];

/** `inHead`: inside the idea's head card, under its stage line (components/dashboard/team/OverviewIdea `below`): no card and no stage line of its own. */
export function IdeaSteps({ c, inHead = false }: { c: ReducedCase; inHead?: boolean }) {
  const ctx = useDemo();
  const { S, seed, act, showToast, log, f, actorUserId } = ctx;
  const t = useT();
  const fmt = useFormat();
  const locale = useLocale();
  const [chat, setChat] = useState<string | null>(null);
  const [adding, setAdding] = useState<StepKind | "menu" | null>(null);
  if (!onStepsWay(c) || c.decided !== null || c.withdrawn !== null) return null;

  const check = (type: string, payload: EventPayload) => mayAppend(actorOf(ctx), { type, target: c.id, payload }, S, locale);
  const may = (type: string, payload: EventPayload) => check(type, payload).ok;
  /** Send one event after the rules said yes; a refusal is shown, never sent. */
  const send = (type: string, payload: EventPayload, go: () => void): boolean => {
    const v = check(type, payload);
    if (!v.ok) { showToast(v.error); return false; }
    go();
    return true;
  };
  const desk = may("case.step.added", { stepKind: "own", title: "-" });
  const steps = currentSteps(c);
  const owed = missingRuleApprovals(c, S);
  // Anyone but the desk sees only the steps that ask them, without the stage line: the raiser's page has its own (Paper "Progress · idea").
  const shown = desk ? steps : steps.filter((s) => actorUserId !== null && s.toUserId === actorUserId);
  if (!desk && shown.length === 0) return null;
  const done = steps.filter((s) => s.answer !== null && s.answer.answer !== "no").length;
  const back = backFrom(c);
  const chats = log.events.filter((e) => e.type === "case.commented" && e.target === c.id && typeof e.payload.stepId === "string");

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
    <section className={styles.card} aria-label={t("inbox.stepsTitle")} data-testid="idea-steps" data-in-head={inHead || undefined}>
      {desk && !inHead && <ol className={styles.stages} aria-label={t("inbox.stageLine")}>
        {stages.map((s) => (
          <li key={s.key} className={styles.stage} data-state={s.state} data-testid={"idea-stage-" + s.key}>
            <span className={styles.stageBar} aria-hidden="true">{s.state === "done" ? "✓" : ""}</span>
            <span className={styles.stageName}>{s.label}</span>
            <span className={styles.stageSub}>{s.sub}</span>
          </li>
        ))}
      </ol>}
      {back && <Back b={back} f={f} />}
      <div className={styles.head}>
        <h2 className={styles.title}>{t(desk ? "inbox.stepsTitle" : "inbox.stepsAskedOfYou")}</h2>
        {desk && steps.length > 0 && <span className={styles.count}>{t("inbox.stepsCount", { done, n: steps.length })}</span>}
      </div>
      <ul className={styles.list}>
        {shown.map((st) => (
          <StepRow key={st.id} c={c} st={st} open={chat === st.id} onChat={() => setChat(chat === st.id ? null : st.id)}
            said={chats.filter((e) => e.payload.stepId === st.id).map((e) => ({ id: e.id, by: e.actor, text: e.payload.text ?? "", day: e.day }))}
            may={may} send={send} />
        ))}
        {desk && owed.map((a) => (
          <li key={"rule-" + a.userId} className={styles.row} data-state="rule" data-testid="step-rule">
            <span className={styles.mark} data-state="open" aria-hidden="true" />
            <span className={styles.main}>
              <span className={styles.name}>{a.amountEur !== null ? t("inbox.stepsFunding", { amount: fmt.euro(a.amountEur) }) : t("inbox.stepsApproval", { name: a.name })}</span>
              <span className={styles.sub}>{t("inbox.stepsRule", { name: a.name })}</span>
            </span>
            <span className={styles.tools}>
              <button type="button" className={styles.btn} onClick={() => { const p: EventPayload = { stepKind: "approval", toUserId: a.userId, to: a.name, ...(a.amountEur !== null ? { amountEur: a.amountEur } : {}) }; send("case.step.added", p, () => act.addStep(c.id, p)); }}>{t("inbox.stepsRuleAdd")}</button>
            </span>
          </li>
        ))}
        {desk && (adding === null ? (
          <li className={styles.row} data-state="add">
            <button type="button" className={styles.addRow} onClick={() => setAdding("menu")} data-testid="step-add">
              <span className={styles.mark} data-state="add" aria-hidden="true">+</span>
              <span className={styles.name}>{t("inbox.stepsAdd")}</span>
            </button>
          </li>
        ) : adding === "menu" ? (
          <li className={styles.menu} role="menu" aria-label={t("inbox.stepsAdd")}>
            {KINDS.map((k) => (
              <button key={k} type="button" role="menuitem" className={styles.kind} onClick={() => setAdding(k)} data-testid={"step-kind-" + k}>
                <span className={styles.kindIcon} aria-hidden="true">{k === "approval" ? "€" : k === "check" ? "?" : k === "ask" ? "✉" : k === "trial" ? "▷" : "+"}</span>
                <span className={styles.main}>
                  <span className={styles.name}>{k === "ask" ? t("inbox.stepsKindAsk", { name: c.from }) : t(KIND_KEY[k])}</span>
                  <span className={styles.sub}>{t(KIND_SUB[k])}</span>
                </span>
              </button>
            ))}
            <button type="button" className={styles.link} onClick={() => setAdding(null)}>{t("inbox.stepsCancel")}</button>
          </li>
        ) : (
          <AddForm c={c} kind={adding} people={peopleOf(seed.seats)} today={S.day} f={f}
            onCancel={() => setAdding(null)}
            onAdd={(p) => { if (send("case.step.added", p, () => act.addStep(c.id, p))) setAdding(null); }}
            dayOf={(iso) => dayOfDate(iso, S.clock, new Date(), S.day)} />
        ))}
      </ul>
    </section>
  );
}

/** "Back from …" (Paper "KEEP · Inbox idea · sent again, changed"): what the raiser wrote and which parts changed, the change itself one click away. */
function Back({ b, f }: { b: BackFrom; f: (day: number) => string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const parts = [b.changed.title && t("inbox.backTitle"), b.changed.body && t("inbox.backText")].filter((p): p is string => typeof p === "string");
  return (
    <div className={styles.back} data-testid="idea-back">
      <div className={styles.backHead}>
        <span className={styles.backWho}>{t("inbox.backFrom", { name: b.by })}</span>
        <span className={styles.backWhen}>{f(b.day)} · v{b.now.version}</span>
      </div>
      <div className={styles.backBody}>
        <span className={styles.backAvatar} data-avatar={avatarTone(b.by)} aria-hidden="true">{initialsOf(b.by)}</span>
        <div className={styles.backMain}>
          <p className={styles.backText}>{b.text ?? t("inbox.backResent")}</p>
          {parts.length > 0 && (
            <div className={styles.backChanged}>
              <span className={styles.backLabel}>{t("inbox.backChanged")}</span>
              {parts.map((p) => <span key={p} className={styles.backChip}>{p}</span>)}
              <button type="button" className={styles.backSee} aria-expanded={open} onClick={() => setOpen(!open)} data-testid="idea-back-see">{open ? t("inbox.backHide") : t("inbox.backSee")}</button>
            </div>
          )}
          {open && b.before && (
            <div className={styles.backDiff}>
              <div className={styles.backOld}><span className={styles.backLabel}>{t("inbox.backBefore", { n: b.before.version })}</span>{b.changed.title && <strong>{b.before.title}</strong>}<p>{b.before.body}</p></div>
              <div><span className={styles.backLabel}>{t("inbox.backNow", { n: b.now.version })}</span>{b.changed.title && <strong>{b.now.title}</strong>}<p>{b.now.body}</p></div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const KIND_KEY = { approval: "inbox.stepsKindApproval", check: "inbox.stepsKindCheck", ask: "inbox.stepsKindAsk", trial: "inbox.stepsKindTrial", own: "inbox.stepsKindOwn" } as const;
const KIND_SUB = { approval: "inbox.stepsKindApprovalSub", check: "inbox.stepsKindCheckSub", ask: "inbox.stepsKindAskSub", trial: "inbox.stepsKindTrialSub", own: "inbox.stepsKindOwnSub" } as const;

type Said = { id: string; by: string; text: string; day: number };
type RowProps = {
  c: ReducedCase; st: CaseStep; open: boolean; onChat: () => void; said: Said[];
  may: (type: string, payload: EventPayload) => boolean; send: (type: string, payload: EventPayload, go: () => void) => boolean;
};

function StepRow({ c, st, open, onChat, said, may, send }: RowProps) {
  const { act, f, actorUserId } = useDemo();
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

type AddProps = {
  c: ReducedCase; kind: StepKind; people: { userId: string; name: string }[]; today: number; f: (day: number) => string;
  onCancel: () => void; onAdd: (p: EventPayload) => void; dayOf: (iso: string) => number | null;
};

function AddForm({ c, kind, people, onCancel, onAdd, dayOf }: AddProps) {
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
