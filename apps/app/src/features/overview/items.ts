// The Projects Overview as one list (Paper "Overview · final + interactions", A and B): every project this person may
// see - where each stands, whose desk it is on, and what its status chip says. Projects only: an idea is never listed
// under Projects (docs/DESIGN_RULES.md §8). Facts only; the page builds the sentences. Pure: projects in, items out, plus
// the pill counts, the search and the sort the page offers.
import { board, nextMove, projectLabel } from "@/features/projects/selectors";
import type { ProjectStatus, ReducedProject, VerdictWord } from "@/features/projects/types";

/** What the status chip says. `n`: days (late) or steps (blocked); `day`: a due date; `verdict`: a measured result. */
type ItemStatus =
  | { what: "yourMove" }
  | { what: "blocked"; n: number }
  | { what: "late"; n: number }
  | { what: "recognised" }
  | { what: "verdict"; verdict: VerdictWord }
  | { what: "due"; day: number }
  | { what: "none" };

/** Where it stands: the project's stage with its board. */
type ItemStage = { status: ProjectStatus; done: number; total: number; blocked: number };

type ItemDesk = { name: string | null; userId: string | null; you: boolean };

export type OverviewItem = {
  id: string;
  /** The app path that opens it, without the company. */
  path: string;
  /** Its number: P-5. */
  key: string;
  title: string;
  stage: ItemStage;
  desk: ItemDesk;
  status: ItemStatus;
  yourMove: boolean;
  raisedDay: number;
  updatedDay: number;
};

const lastDay = (history: readonly { day: number }[], from: number) => history.reduce((d, e) => Math.max(d, e.day), from);

/** A project. Its desk is the lead, or whoever a late move went up to; the chip says the most pressing thing first. */
export function projectItem(p: ReducedProject, day: number, userId: string | null): OverviewItem {
  const by = board(p);
  const counted = p.steps.filter((s) => !s.dropped);
  const lead = userId !== null && p.leadUserId === userId;
  const yourMove = lead && nextMove(p, day) !== null;
  const status: ItemStatus = yourMove ? { what: "yourMove" }
    : by.blocked.length > 0 ? { what: "blocked", n: by.blocked.length }
    : p.overdue && p.dueDay !== null ? { what: "late", n: Math.max(1, day - p.dueDay) }
    : p.status === "recognised" ? { what: "recognised" }
    : p.verdict && (p.status === "measuring" || p.status === "measured") ? { what: "verdict", verdict: p.verdict }
    : p.dueDay !== null ? { what: "due", day: p.dueDay }
    : { what: "none" };
  const desk: ItemDesk = p.escalated ? { name: p.escalated.to, userId: null, you: false } : { name: p.lead || null, userId: p.leadUserId, you: lead };
  return {
    id: p.id, path: "/projects/" + encodeURIComponent(p.id), key: projectLabel(p), title: p.title,
    stage: { status: p.status, done: counted.filter((s) => s.column === "done").length, total: counted.length, blocked: by.blocked.length },
    desk, status, yourMove, raisedDay: p.openedDay, updatedDay: lastDay(p.history, p.openedDay),
  };
}

/** The projects the Overview lists: every one but a stopped one. */
export const listedProject = (p: Pick<ReducedProject, "status">) => p.status !== "stopped";

// ── the pills, the search and the sort ──

export type Show = "all" | "move";
export const SHOWS: readonly Show[] = ["all", "move"];
export const isShow = (s: string | null): s is Show => s !== null && (SHOWS as readonly string[]).includes(s);

export const showItems = (items: readonly OverviewItem[], show: Show) => items.filter((i) => show === "all" || i.yourMove);

export const showCounts = (items: readonly OverviewItem[]): Record<Show, number> =>
  ({ all: items.length, move: showItems(items, "move").length });

/** Every word of the query somewhere in the title, the key or the desk. */
export function searchItems(items: readonly OverviewItem[], query: string): OverviewItem[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [...items];
  return items.filter((i) => {
    const hay = [i.title, i.key, i.desk.name].filter(Boolean).join(" ").toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

/** Only the items on one person's desk (the person card's "Show only theirs"). */
export const deskItems = (items: readonly OverviewItem[], name: string) => items.filter((i) => i.desk.name === name);

export type SortKey = "needs" | "updated" | "raised" | "stage" | "name";
export const SORT_KEYS: readonly SortKey[] = ["needs", "updated", "raised", "stage", "name"];
export type SortDir = "newest" | "oldest";

/** How pressing an item is: your move, then late or blocked, then the rest. */
export function urgency(i: OverviewItem): number {
  const s = i.status;
  if (s.what === "yourMove") return 0;
  if (s.what === "late" || s.what === "blocked") return 1;
  return 2;
}

const dueDayOf = (i: OverviewItem) => (i.status.what === "due" ? i.status.day : Infinity);
const STAGE_RANK: Record<ProjectStatus, number> = { planning: 0, running: 1, measuring: 2, measured: 3, recognised: 4, stopped: 5 };
const stageRank = (i: OverviewItem) => STAGE_RANK[i.stage.status];

/**
 * "Needs you first" (the default): urgency, then the earliest due day, then the latest change. The other keys sort by
 * that column; `dir` turns dates round (newest first by default) and names and stages too.
 */
export function sortItems(items: readonly OverviewItem[], key: SortKey, dir: SortDir = "newest"): OverviewItem[] {
  const flip = dir === "oldest" ? -1 : 1;
  const out = [...items];
  if (key === "needs") return out.sort((a, b) => urgency(a) - urgency(b) || dueDayOf(a) - dueDayOf(b) || b.updatedDay - a.updatedDay);
  if (key === "updated") return out.sort((a, b) => flip * (b.updatedDay - a.updatedDay) || a.title.localeCompare(b.title));
  if (key === "raised") return out.sort((a, b) => flip * (b.raisedDay - a.raisedDay) || a.title.localeCompare(b.title));
  if (key === "stage") return out.sort((a, b) => flip * (stageRank(a) - stageRank(b)) || urgency(a) - urgency(b));
  return out.sort((a, b) => flip * a.title.localeCompare(b.title));
}

/** What the person card counts: how many of the listed items sit on that desk, and how many of those are late. */
export function deskStats(items: readonly OverviewItem[], name: string): { held: number; late: number } {
  const mine = deskItems(items, name);
  return { held: mine.length, late: mine.filter((i) => i.status.what === "late").length };
}
