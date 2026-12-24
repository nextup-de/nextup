// The two lines of a step's row on an idea's page: what the step is, and what became of it so far.
import type { CaseStep } from "@/features/cases/steps";
import type { T } from "@/i18n";
import type { useFormat } from "@/i18n/client";

type Words = { t: T; fmt: ReturnType<typeof useFormat>; f: (day: number) => string };

/** `name`: the person it asks. */
export function stepTitle(st: CaseStep, name: string, { t, fmt }: Words): string {
  switch (st.kind) {
    case "approval": return st.amountEur !== null ? t("inbox.stepsFunding", { amount: fmt.euro(st.amountEur) }) : t("inbox.stepsApproval", { name });
    case "check": return t("inbox.stepsCheck", { name });
    case "ask": return t("inbox.stepsAsk", { name });
    case "trial": return t("inbox.stepsTrial", { name: st.title });
    default: return st.title;
  }
}

const quote = (s: string) => (s ? ` · “${s}”` : "");

/** Answered: the answer, its day and its words. Open: who was asked and when, until when, the last reminder, and the question. */
export function stepStanding(st: CaseStep, name: string, { t, f }: Words): string {
  const a = st.answer;
  if (a !== null) return t(a.answer === "yes" ? "inbox.stepsYes" : a.answer === "no" ? "inbox.stepsNo" : "inbox.stepsDone", { date: f(a.day) }) + quote(a.text);
  const reminded = st.reminded.at(-1);
  const parts = [
    t("inbox.stepsAsked", { name, date: f(st.day) }),
    st.kind === "trial" && st.endDay !== null ? t("inbox.stepsUntil", { date: f(st.endDay) }) : "",
    reminded !== undefined ? t("inbox.stepsReminded", { date: f(reminded) }) : "",
  ];
  return parts.filter(Boolean).join(" · ") + (st.kind !== "approval" && st.kind !== "trial" ? quote(st.title) : "");
}
