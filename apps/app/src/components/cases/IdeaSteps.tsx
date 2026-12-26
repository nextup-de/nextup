"use client";
// "Before you decide" on an idea's page (Paper "KEEP · Inbox idea · steps open" and "· add a step"; Kevin, 30 Nov 2026, nextup#1046): the
// steps the desk asked before its yes, each with its state, its own chat, a reminder and, for the person it asks, the answer. The desk adds
// a step from a short menu (approval or funding, a check with someone, a question to the raiser, a trial, its own step), and the approvals
// the company's rules ask for are offered until they are steps. Who may do what is asked of the rights code (features/cases/permissions.ts).
import { useState } from "react";
import { useAct, useShell, useViewer, useWorkspace } from "@/components/workspace/contexts";
import { actorOf, peopleOf } from "@/components/workspace/viewer";
import { backFrom } from "@/features/cases/back";
import type { EventPayload } from "@/features/cases/events";
import { mayAppend } from "@/features/cases/permissions";
import type { ReducedCase } from "@/features/cases/reducer";
import { missingRuleApprovals, onStepsWay } from "@/features/cases/rule-steps";
import { dayOfDate } from "@/features/cases/sheets";
import { currentSteps, type StepKind } from "@/features/cases/steps";
import { useLocale, useT } from "@/i18n/client";
import { IdeaStepAdd } from "./IdeaStepAdd";
import { IdeaStepMenu } from "./IdeaStepMenu";
import { IdeaStepRow } from "./IdeaStepRow";
import { IdeaStepRule } from "./IdeaStepRule";
import { IdeaStepStages } from "./IdeaStepStages";
import { IdeaStepsBack } from "./IdeaStepsBack";
import styles from "./IdeaSteps.module.css";

/** `inHead`: inside the idea's head card, under its stage line (components/dashboard/team/OverviewIdea `below`): no card and no stage line of its own. */
export function IdeaSteps({ c, inHead = false }: { c: ReducedCase; inHead?: boolean }) {
  const viewer = useViewer();
  const { actorUserId } = viewer;
  const { S, seed, log, f } = useWorkspace();
  const act = useAct();
  const { showToast } = useShell();
  const t = useT();
  const locale = useLocale();
  const [chat, setChat] = useState<string | null>(null);
  const [adding, setAdding] = useState<StepKind | "menu" | null>(null);
  if (!onStepsWay(c) || c.decided !== null || c.withdrawn !== null) return null;

  const check = (type: string, payload: EventPayload) => mayAppend(actorOf(viewer), { type, target: c.id, payload }, S, locale);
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

  return (
    <section className={styles.card} aria-label={t("inbox.stepsTitle")} data-testid="idea-steps" data-in-head={inHead || undefined}>
      {desk && !inHead && <IdeaStepStages c={c} steps={steps} done={done} />}
      {back && <IdeaStepsBack b={back} f={f} />}
      <div className={styles.head}>
        <h2 className={styles.title}>{t(desk ? "inbox.stepsTitle" : "inbox.stepsAskedOfYou")}</h2>
        {desk && steps.length > 0 && <span className={styles.count}>{t("inbox.stepsCount", { done, n: steps.length })}</span>}
      </div>
      <ul className={styles.list}>
        {shown.map((st) => (
          <IdeaStepRow key={st.id} c={c} st={st} open={chat === st.id} onChat={() => setChat(chat === st.id ? null : st.id)}
            said={chats.filter((e) => e.payload.stepId === st.id).map((e) => ({ id: e.id, by: e.actor, text: e.payload.text ?? "", day: e.day }))}
            may={may} send={send} />
        ))}
        {desk && owed.map((a) => <IdeaStepRule key={"rule-" + a.userId} c={c} a={a} send={send} />)}
        {desk && (adding === null ? (
          <li className={styles.row} data-state="add">
            <button type="button" className={styles.addRow} onClick={() => setAdding("menu")} data-testid="step-add">
              <span className={styles.mark} data-state="add" aria-hidden="true">+</span>
              <span className={styles.name}>{t("inbox.stepsAdd")}</span>
            </button>
          </li>
        ) : adding === "menu" ? (
          <IdeaStepMenu c={c} onPick={(k) => setAdding(k)} onCancel={() => setAdding(null)} />
        ) : (
          <IdeaStepAdd c={c} kind={adding} people={peopleOf(seed.seats)} today={S.day} f={f}
            onCancel={() => setAdding(null)}
            onAdd={(p) => { if (send("case.step.added", p, () => act.addStep(c.id, p))) setAdding(null); }}
            dayOf={(iso) => dayOfDate(iso, S.clock, new Date(), S.day)} />
        ))}
      </ul>
    </section>
  );
}
