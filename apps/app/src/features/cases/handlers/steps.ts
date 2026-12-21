// The steps the desk asks for before its yes (30 Nov 2026, features/cases/steps.ts): case.step.added, case.step.answered,
// case.step.reminded, case.step.removed.
import { byClock } from "@/features/clock/actor";
import { STEP_KINDS, STEP_TEXT_MAX, STEP_TITLE_MAX, stepRound, type StepAnswer, type StepKind } from "../steps";
import type { Handler } from "./context";

const added: Handler = (ctx, { ev, pl, d, target, uid }) => {
  // The desk asks for something before it decides (30 Nov 2026). Only while the idea waits for its judgement.
  const c = ctx.cases[target];
  const kind = pl.stepKind;
  if (!c || c.decided !== null || c.withdrawn !== null || !(c.status === "open" || c.status === "discussion" || c.status === "asked")) return;
  if (typeof kind !== "string" || !(STEP_KINDS as readonly string[]).includes(kind) || c.steps.some((s) => s.id === ev.id)) return;
  const amount = kind === "approval" && Number.isInteger(pl.amountEur) && (pl.amountEur as number) >= 0 ? (pl.amountEur as number) : null;
  c.steps.push({
    id: ev.id, kind: kind as StepKind, title: (pl.title ?? "").trim().slice(0, STEP_TITLE_MAX), to: (pl.to ?? "").trim(), toUserId: typeof pl.toUserId === "string" ? pl.toUserId : null,
    amountEur: amount, endDay: kind === "trial" && Number.isInteger(pl.endDay) ? (pl.endDay as number) : null, round: stepRound(c),
    day: d, by: ev.actor, byUserId: uid, byRule: byClock(ev), answer: null, answers: [], reminded: [], removed: null,
  });
  c.history.push(ev);
};

const changed: Handler = (ctx, { ev, pl, d, target, uid }) => {
  const c = ctx.cases[target];
  const st = c?.steps.find((s) => s.id === pl.stepId);
  // A step of an earlier round is history; a decided idea's steps are closed with it.
  if (!c || !st || st.removed !== null || st.round !== stepRound(c) || c.decided !== null) return;
  if (ev.type === "case.step.answered") {
    const said = pl.stepAnswer;
    // An approval says yes or no and may change its mind; every other kind is done once.
    if (st.kind === "approval" ? said !== "yes" && said !== "no" : said !== "done" || st.answer !== null) return;
    const answer = { answer: said as StepAnswer, text: (pl.text ?? "").trim().slice(0, STEP_TEXT_MAX), day: d, by: ev.actor, byUserId: uid };
    st.answer = answer;
    st.answers.push(answer);
  } else if (ev.type === "case.step.reminded") {
    if (st.answer !== null) return;
    st.reminded.push(d);
  } else {
    // Nobody overrules an approval's no by taking the step away.
    if (st.kind === "approval" && st.answer?.answer === "no") return;
    st.removed = { day: d, by: ev.actor, byUserId: uid };
  }
  c.history.push(ev);
};

export const STEP_HANDLERS: [string, Handler][] = [
  ["case.step.added", added],
  ["case.step.answered", changed],
  ["case.step.reminded", changed],
  ["case.step.removed", changed],
];
