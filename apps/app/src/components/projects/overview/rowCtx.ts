// What every row, card and popover of the Overview list shares: the open popover, the formatters, the moves.
import type { OverviewItem } from "@/features/overview/items";
import type { Locale, T } from "@/i18n";
import type { useOverviewPrefs } from "./overviewListPrefs";

export type Pop = { id: string; kind: "more" | "chip" | "person" } | { id: "sort"; kind: "sort" } | null;

export type RowCtx = {
  t: T; f: (d: number) => string; locale: Locale; q: string; ago: (day: number) => string; href: (p: string) => string;
  pop: Pop; toggle: (p: Pop) => void; setPop: (p: Pop) => void; open: (i: OverviewItem) => void; copy: (i: OverviewItem) => void; copied: string | null;
  prefs: ReturnType<typeof useOverviewPrefs>[0]; setPrefs: ReturnType<typeof useOverviewPrefs>[1];
  /** Remind, Follow and Leave do nothing on the server yet (overviewListPrefs.ts): only the demo shows them. */
  standIns: boolean;
  items: OverviewItem[]; setPerson: (name: string | null) => void; personLink: (userId: string | null) => string | null;
};

/** A click on the row opens it, unless it landed on one of its own buttons or links. */
export const rowClick = (i: OverviewItem, ctx: RowCtx) => (e: React.MouseEvent) => {
  if (e.target instanceof Element && e.target.closest("button, a, [data-pop]")) return;
  ctx.open(i);
};
