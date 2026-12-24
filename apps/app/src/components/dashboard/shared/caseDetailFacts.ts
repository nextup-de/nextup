// What the card under an idea says that needs working out: who it hits and what was corrected. A pure reader of the workspace.
import type { Look } from "@/components/workspace/types";
import type { ReducedCase } from "@/features/cases/reducer";
import { raisedWith } from "@/features/cases/rows";
import { affectedOn, rescoresOn } from "@/features/cases/selectors";

export function caseFacts({ log, me }: Look, c: ReducedCase) {
  const { affected: raisedFor } = raisedWith(c);
  const affected = affectedOn(log, c.id);
  return {
    standing: [...raisedFor, ...affected.map((a) => a.name).filter((n) => !raisedFor.includes(n))],
    updates: rescoresOn(log, c.id),
    mine: me.userId !== null && c.fromUserId === me.userId,
    reasons: affected.filter((a) => a.why), // leads say why it hits their team
  };
}
