// The idea a person has open, as the NextUp AI panel's context on the idea page (Paper "NextUp AI open", Kevin 4 Dec 2026).
// Plain text with English labels, no names: who is asked or who decides is a role or nothing. The assistant redacts it like
// every other text before a model sees it (features/assist/index.ts), and the server builds it from the case the viewer may
// open, never from the browser (app/api/[company]/assist/route.ts); only the local demo, which has no server log, sends it.
import type { ReducedCase } from "@/features/cases/reducer";
import { currentSteps, stepOpen, type CaseStep } from "@/features/cases/steps";

export const MAX_IDEA = 4000;

const STEP: Record<CaseStep["kind"], string> = { approval: "approval", check: "check with someone", ask: "question to the raiser", trial: "trial", own: "own step" };

function stage(c: ReducedCase): string {
  if (c.shipped) return "done, the project shipped";
  if (c.building) return "a project, being built";
  if (c.decided) return c.decided.answer === "yes" ? "said yes to, it became a project" : `decided: ${c.decided.answer}`;
  if (c.withdrawn) return "withdrawn by the raiser";
  if (c.status === "asked") return "sent back to the raiser with a question";
  return c.open ? "on the team lead's desk, waiting for a decision" : "closed";
}

/** What the idea still lacks for a yes, in plain words: the mock reads it, and the model gets it as a hint. */
export function ideaGaps(c: ReducedCase): string[] {
  const gaps: string[] = [];
  if (!c.reason.trim()) gaps.push("why it matters today (what it costs now)");
  if (!c.upside.trim()) gaps.push("what it brings, in numbers if possible");
  if (c.question && !c.question.answer) gaps.push("an answer to the open question");
  for (const s of currentSteps(c)) if (stepOpen(s)) gaps.push(`the ${STEP[s.kind]}${s.title ? ` "${s.title}"` : ""} is still waiting`);
  return gaps;
}

/** The idea as the model reads it. */
export function ideaBrief(c: ReducedCase): string {
  const lines = [`Title: ${c.title}`];
  if (c.body.trim()) lines.push(`What it says: ${c.body.trim()}`);
  if (c.reason.trim()) lines.push(`Why: ${c.reason.trim()}`);
  if (c.upside.trim()) lines.push(`What it brings: ${c.upside.trim()}`);
  lines.push(`Where it stands: ${stage(c)}`);
  if (c.question && !c.question.answer) lines.push(`Open question to the raiser: ${c.question.text}`);
  for (const s of currentSteps(c)) {
    const amount = s.amountEur ? `, €${s.amountEur.toLocaleString("en")}` : "";
    lines.push(`Step (${STEP[s.kind]}${amount}): ${s.title || STEP[s.kind]}, ${stepOpen(s) ? "waiting" : "answered"}`);
  }
  const gaps = ideaGaps(c);
  if (gaps.length) lines.push(`Still missing: ${gaps.join("; ")}`);
  return lines.join("\n").slice(0, MAX_IDEA);
}

/** The "Still missing" line back out of a brief (the mock has only the text). */
export const gapsOf = (brief: string): string[] =>
  brief.split("\n").find((l) => l.startsWith("Still missing: "))?.slice("Still missing: ".length).split("; ").filter(Boolean) ?? [];

/** The "Where it stands" line back out of a brief. */
export const standsOf = (brief: string): string | null =>
  brief.split("\n").find((l) => l.startsWith("Where it stands: "))?.slice("Where it stands: ".length) ?? null;
