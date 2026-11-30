// Items from the steps before the desk's yes (kind `step`; Kevin, 30 Nov 2026, nextup#1046): one item per open step of an idea's current round,
// for the person it asks (an own step: whoever added it). An approval is asked to confirm, every other step is the person's part. Due on the day
// of its one reminder, STEP_REMIND_DAYS working days after it was asked. Derived from the reduced state, nothing stored; the right to answer is
// the one the server checks (features/cases/permissions.ts).
import { currentSteps, STEP_REMIND_DAYS, stepAnswerer } from "@/features/cases/steps";
import { ideaPath } from "@/features/ideas/page-path";
import type { InboxInput, InboxItem } from "../types";

export function stepItems(input: InboxInput): InboxItem[] {
  const { state, me } = input;
  if (me.userId === null) return [];
  const out: InboxItem[] = [];
  for (const c of state.cases) {
    if (!c.steps || c.decided !== null || c.withdrawn !== null) continue; // a hand-built case of an old test may not carry the field
    for (const st of currentSteps(c)) {
      if (st.answer !== null || stepAnswerer(st) !== me.userId) continue;
      out.push({
        id: `step:${st.id}`, ask: st.kind === "approval" ? "confirm" : "part", kind: "step", caseId: c.id, title: c.title, href: ideaPath(c.id),
        dueDay: st.day + STEP_REMIND_DAYS, late: false, dueSoon: false, pinned: false, deskRoleId: null,
      });
    }
  }
  return out;
}
