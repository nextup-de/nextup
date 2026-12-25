// Pinned cases come first in the inbox: which case is pinned is decided in features/overload/pinned.ts, the load of a desk counts the same ones.
import { isPinned } from "@/features/overload/pinned";
import type { InboxSourceInput } from "./sources/cases";
import type { InboxItem } from "./types";

/** Every inbox item of a pinned case is pinned, so every holder of the desk it sits on sees it first (INB's order). Items of other cases are as they were. */
export function pinItems(items: InboxItem[], input: InboxSourceInput): InboxItem[] {
  const pinned = new Set(input.state.cases.filter((c) => isPinned(c, input.state, input.today)).map((c) => c.id));
  if (pinned.size === 0) return items;
  return items.map((i) => (i.caseId !== undefined && pinned.has(i.caseId) ? { ...i, pinned: true } : i));
}
