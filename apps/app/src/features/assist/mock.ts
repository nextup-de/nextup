// A provider with no model behind it: it calls the same tools the real one would and strings the
// top results into a short answer. Used in the demo stage, in e2e and whenever no model is
// configured - so the page works, and the whole pipeline (redaction, tools, citations, audit) is
// exercised, without a network call. Deterministic.
import type { Provider } from ".";
import { gapsOf, standsOf } from "./idea";
import { ellipsizeAtWord } from "@/lib/utils/text";

const WHOLE = ", whole document:";
/** The first hit as one line: a whole document (features/assist/tools.ts) by its title and first line, cut short. */
const first = (out: string) => {
  const lines = out.split("\n");
  const i = lines.findIndex((l) => /^\[S\d+\]/.test(l));
  if (i < 0) return null;
  if (!lines[i].endsWith(WHOLE)) return lines[i];
  const line = (lines[i + 1] ?? "").trim();
  return `${lines[i].slice(0, -WHOLE.length)}: ${ellipsizeAtWord(line, 160)}`;
};
const body = (line: string) => line.replace(/^\[S\d+\]\s*/, "").replace(/[.\s…]+$/, "");
const tagOf = (line: string) => line.match(/^\[(S\d+)\]/)?.[0] ?? "";

export const mockProvider: Provider = {
  id: "mock",
  async run(r) {
    const query = r.question;
    const [route, goal, doc] = await Promise.all([
      r.runTool("list_routes", { query }),
      r.runTool("get_goals", { query }),
      r.runTool("search_documents", { query }),
    ]);
    const lines: string[] = [];
    if (r.idea !== undefined) {
      // Idea mode: where the idea stands and what it still lacks, from the brief; a company fact only when the tools found one.
      const stands = standsOf(r.idea), gaps = gapsOf(r.idea), rt = first(route);
      if (stands) lines.push(`This idea is ${stands}.`);
      lines.push(gaps.length ? `What would help it most: ${gaps.join("; ")}.` : "It already says what it costs today and what it brings; the next move is with whoever decides.");
      if (rt) lines.push(`For the company side: ${body(rt).split(";")[0]} ${tagOf(rt)}.`);
      const text = lines.join(" ");
      for (const piece of text.match(/[^.!?]+[.!?]+\s*/g) ?? [text]) r.onText(piece);
      return { text, model: "mock", tokensIn: 0, tokensOut: 0 };
    }
    const d = first(doc), rt = first(route), g = first(goal);
    if (d) lines.push(`There is something written down on this: ${body(d)} ${tagOf(d)}.`);
    if (rt) {
      const [type, rest] = body(rt).split(": ");
      lines.push(`This sounds like ${type.toLowerCase()}. ${rest?.split(";")[0].replace(/^owner /, "It is owned by the ")} ${tagOf(rt)}.`);
    }
    if (g && rt) lines.push(`It touches the goal "${body(g).split(" - ")[0]}" ${tagOf(g)}.`);
    if (!lines.length) lines.push("I could not find this in the company knowledge. Raise it, so the right person picks it up.");
    else lines.push("If that does not solve it, raise it and it lands with that owner.");

    const text = lines.join(" ");
    // Stream it in sentence-sized pieces, like a model would.
    for (const piece of text.match(/[^.!?]+[.!?]+\s*/g) ?? [text]) r.onText(piece);
    return { text, model: "mock", tokensIn: 0, tokensOut: 0 };
  },
};
