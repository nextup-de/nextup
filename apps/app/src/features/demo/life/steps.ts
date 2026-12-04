// The way from idea to project draft in Musterwerk's day since 30 Nov 2026 (Kevin, nextup#1046; features/cases/steps.ts): the desk asks its
// approvers as steps before it decides, and sometimes a colleague to check something; they answer on later days, a slow one after the clock's
// reminder; when every step is done the desk says yes and the draft opens. An approver's no makes the desk reject the idea with what would make
// it a yes; its raiser changes it and sends it again, and the desk asks afresh. The events are the ones the app writes. Pure.
import type { EventPayload } from "@/features/cases/events";
import type { ReducedCase, State } from "@/features/cases/reducer";
import { missingRuleApprovals } from "@/features/cases/rule-steps";
import { currentSteps, STEP_REMIND_DAYS, yesBlockedBy } from "@/features/cases/steps";
import { pickApprovers, type DeskYes } from "./approval";
import { simulated, type DayCtx, type LifePerson, type Rng } from "./shared";

/** What an approver who says no writes: the reason the desk reads. */
const NO_REASONS: readonly string[] = [
  "Bitte zuerst mit der Instandhaltung klären, wer den Umbau übernimmt und wann die Linie dafür stehen kann.",
  "Mir fehlt eine grobe Kostenschätzung. So kann ich das Geld nicht freigeben.",
  "In diesem Quartal ist die Linie für das Kundenaudit verplant. Später gerne noch einmal.",
];
/** What a colleague is asked to check, and what they answer. */
const CHECKS: readonly (readonly [string, string])[] = [
  ["Passt das zur Schichtplanung?", "Ja, mit der Früh- und Spätschicht abgestimmt."],
  ["Gibt es dafür schon ein Angebot?", "Zwei Angebote liegen vor, das günstigere reicht."],
  ["Ist die Arbeitssicherheit einverstanden?", "Ja, mit einer kurzen Unterweisung vorher."],
];
/** The desk's reject after an approver's no: a reason of at least the company's fewest characters, and what would make it a yes. */
const REJECTS: readonly (readonly [string, string])[] = [
  ["Die Freigabe fehlt: ohne Klärung mit der Instandhaltung können wir das so nicht umsetzen.", "Wenn die Instandhaltung den Umbau übernimmt und einen Termin nennt."],
  ["Die Freigabe fehlt, weil die Kosten offen sind. So können wir es nicht entscheiden.", "Eine grobe Kostenschätzung mit Material und Stunden."],
];
/** What the raiser adds before sending a rejected idea again. */
const REVISIONS: readonly string[] = [
  "Nachtrag: Mit der Instandhaltung abgestimmt, der Umbau passt in den Wartungsstillstand.",
  "Nachtrag: Grobe Kosten geschätzt, unter 3.000 EUR inklusive Material.",
];
/** At most this many rounds per idea: after the second reject the raiser leaves it. */
const MAX_ROUNDS = 2;

/**
 * The desk's first look at an idea it wants to do: it asks the approvers the rules and its own judgement name (pickApprovers), and in some
 * rounds a colleague of its department to check something. Returns the approvers it asked and how many steps it added; none: the desk says yes at once.
 */
export function askSteps(c: ReducedCase, state: State, owner: LifePerson, r: Rng, ctx: DayCtx, mayAsk: (userId: string) => boolean): { approvers: string[]; total: number } {
  const round = c.reopens.length;
  const approvers = pickApprovers(c, state, owner, r, mayAsk).flatMap((s) => (s.userId === undefined ? [] : [s.userId]));
  approvers.forEach((userId, i) => {
    const name = ctx.personById.get(userId)?.name ?? state.seats.find((s) => s.userId === userId)?.label ?? "";
    const budget = i === 0 && c.cost !== null ? { amountEur: c.cost.eur } : {};
    ctx.at(`${c.id}:s${round}:a${i}`, "case.step.added", owner, c.id, { stepKind: "approval", toUserId: userId, to: name, ...budget });
  });
  const colleague = ctx.people.find((p) => p.dept === owner.dept && p.id !== owner.id && p.id !== c.fromUserId && simulated(ctx, p.id) !== null);
  let checks = 0;
  if (colleague && r.chance(0.4)) {
    const [title] = r.pick(CHECKS);
    ctx.at(`${c.id}:s${round}:check`, "case.step.added", owner, c.id, { stepKind: "check", title, toUserId: colleague.id, to: colleague.name });
    checks = 1;
  }
  return { approvers, total: approvers.length + checks };
}

/**
 * One working day of an idea whose desk asked its steps: each person the simulation answers for answers one or two working days after they
 * were asked (a slow one after the clock's reminder); in some rounds one approver says no. When every step is done the desk says yes and the
 * draft opens; after a no it rejects the idea the next day.
 */
export function stepsDay(c: ReducedCase, state: State, owner: LifePerson, ctx: DayCtx, yes: () => DeskYes): void {
  const { today, at } = ctx;
  const round = c.reopens.length;
  const rr = ctx.stable(`round:${c.id}:${round}`);
  const steps = currentSteps(c);
  const approvals = steps.filter((s) => s.kind === "approval");
  const dissent = round < MAX_ROUNDS - 1 && rr.chance(round === 0 ? 0.3 : 0.1) ? rr.int(0, Math.max(0, approvals.length - 1)) : -1;
  for (const st of steps) {
    if (st.answer !== null) continue;
    const who = simulated(ctx, st.toUserId);
    if (!who) continue; // a real person or a demo account: they answer in the app
    const sr = ctx.stable(`step:${st.id}`);
    const delay = sr.chance(0.2) ? sr.int(STEP_REMIND_DAYS + 1, STEP_REMIND_DAYS + 3) : sr.int(1, 2);
    if (today - st.day < delay) continue;
    if (st.kind === "approval") {
      if (approvals.indexOf(st) === dissent) at(`${st.id}:no`, "case.step.answered", who, c.id, { stepId: st.id, stepAnswer: "no", text: sr.pick(NO_REASONS) });
      else at(`${st.id}:yes`, "case.step.answered", who, c.id, { stepId: st.id, stepAnswer: "yes" });
    } else {
      const answer = CHECKS.find(([q]) => q === st.title)?.[1] ?? "Erledigt.";
      at(`${st.id}:done`, "case.step.answered", who, c.id, { stepId: st.id, stepAnswer: "done", text: answer });
    }
  }
  if (!simulated(ctx, owner.id)) return; // a real person's or a demo account's desk decides in the app
  const blocked = yesBlockedBy(c);
  if (blocked === "no") {
    const said = approvals.find((s) => s.answer?.answer === "no")?.answer;
    if (said && today - said.day >= 1) {
      const [reason, changeIf] = rr.pick(REJECTS);
      at(`${c.id}:s${round}:reject`, "case.decided", owner, c.id, { answer: "no", reason, changeIf });
    }
    return;
  }
  if (blocked === null && missingRuleApprovals(c, state).length === 0) at(`${c.id}:s${round}:yes`, "case.decided", owner, c.id, yesPayload(yes()));
}

/** The desk's yes that opens the draft (as the yes sheet sends it, features/projects/accept.ts). */
export const yesPayload = (yes: DeskYes): EventPayload => ({ answer: "yes", draft: true, projectId: yes.projectId, lead: yes.lead.name, leadUserId: yes.lead.id, title: yes.title, raiserNote: yes.raiserNote });

/** A rejected idea of the simulation: its raiser waits two to four days, adds to it and sends it again; a second reject stays. */
export function resendDay(c: ReducedCase, ctx: DayCtx): void {
  if (c.decided?.answer !== "no" || c.steps.length === 0 || c.reopens.length >= MAX_ROUNDS - 1) return;
  const raiser = simulated(ctx, c.fromUserId);
  if (!raiser) return;
  const round = c.reopens.length;
  const br = ctx.stable(`back:${c.id}:${round}`);
  if (ctx.today - c.decided.day < br.int(2, 4)) return;
  ctx.at(`${c.id}:s${round}:revised`, "case.revised", raiser, c.id, { body: `${c.body}\n\n${br.pick(REVISIONS)}` });
  ctx.at(`${c.id}:s${round}:resent`, "case.reopened", raiser, c.id, { why: "resent" });
}
