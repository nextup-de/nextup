// "Back from …" on the desk's idea page (Paper "KEEP · Inbox idea · sent again, changed"): the raiser's last move back to the desk (the
// answer to a send back, or the idea sent again after a no), what they wrote and which parts of the idea changed since the desk asked or
// said no. Read from the case's history only; no fact of its own. Gone once the desk asks again or decides.
import type { CaseEvent } from "./events";
import type { ReducedCase, Version } from "./reducer";

export type BackFrom = {
  kind: "answered" | "resent";
  by: string; day: number; ts: number;
  /** The raiser's answer; null when the idea was only sent again. */
  text: string | null;
  /** The version now, and the one the desk saw when it asked or said no; `before` is null when nothing was rewritten since. */
  now: Version; before: Version | null;
  changed: { title: boolean; body: boolean };
};

const isBack = (e: CaseEvent) => e.type === "case.answered" || (e.type === "case.reopened" && e.payload.why === "resent");
const isDesk = (e: CaseEvent) => e.type === "case.asked" || e.type === "case.decided";

export function backFrom(c: Pick<ReducedCase, "history" | "versions">): BackFrom | null {
  const h = c.history;
  let i = -1;
  for (let k = h.length - 1; k >= 0; k--) {
    if (isDesk(h[k])) return null; // the desk moved after the raiser: nothing is "back" any more
    if (isBack(h[k])) { i = k; break; }
  }
  if (i < 0) return null;
  let j = i - 1;
  while (j >= 0 && !isDesk(h[j])) j--;
  const revised = h.slice(j + 1).filter((e) => e.type === "case.revised").length;
  const now = c.versions[c.versions.length - 1];
  if (!now) return null;
  const before = revised > 0 ? c.versions[c.versions.length - 1 - revised] ?? null : null;
  const e = h[i];
  const text = e.type === "case.answered" ? (e.payload.text ?? "").trim() || null : null;
  return {
    kind: e.type === "case.answered" ? "answered" : "resent", by: e.actor, day: e.day, ts: e.ts, text, now, before,
    changed: { title: before !== null && before.title !== now.title, body: before !== null && before.body !== now.body },
  };
}
