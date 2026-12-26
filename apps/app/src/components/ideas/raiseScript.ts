// A prepared conversation for the raise page (Raise.tsx `script`): what the coach answers and what the page shows while the author
// follows it. Only the shape; the static demo brings its own (components/demo/DemoRaise.tsx), a company's page has none.
import type { Dial, DialKey, Move, Topic } from "@/features/ideas/raise";

type Turn = { role: "user" | "assistant"; text: string };

export type RaiseScript = {
  /** Where a conversation stands: the index of the step said next, -1 once the author wrote something of their own. */
  step: (turns: readonly Turn[]) => number;
  /** The prepared reply to `text` after `before`; null when it is not the next step. */
  reply: (before: readonly Turn[], text: string) => string | null;
  /** How long the coach thinks before it. */
  thinkMs: number;
  /** The rail at a step. */
  rail: (at: number) => Topic[];
  /** What the answer said at a step moved. */
  moves: (answer: number) => Partial<Record<DialKey, Move>> | undefined;
  /** The dials and the overall score as they read after so many answers. */
  dials: (answers: number, dials: readonly Dial[]) => Dial[];
  overall: (answers: number) => number;
  /** What the published case says instead of the raw conversation. */
  outgoing: { body: string; upside: string };
};
