// The dashboard's table as facts (DashboardView): which rows this viewer sees under the status, filter and sort
// picked, the page they are on, and the words for a row's status, step and desk. No React.
import type { DemoContext } from "@/components/dashboard/DemoProvider";
import type { MessageKey, T } from "@/i18n";
import { visibleTo } from "@/components/dashboard/derive";
import { inStatus, type ListStatus } from "@/features/cases/discussion";
import { dashboardRow, OVERVIEW_STEP_COUNT, overviewStepLabels, type DashRow, type OverviewStatus } from "@/features/cases/rows";
import { onDeskOf } from "@/features/cases/selectors";
import { pageOf, type DeskLabel } from "@/features/overview/rows";

export type Filter = "all" | "move" | "problem" | "idea" | "mine";
export type Sort = "move" | "wait";
export type Menu = "status" | "filter" | "sort" | null;
export const FILTER_LABEL: Record<Filter, MessageKey> = { all: "team.dashFilterAll", move: "team.dashFilterMove", problem: "team.dashFilterProblem", idea: "team.dashFilterIdea", mine: "team.dashFilterMine" };
export const SORT_LABEL: Record<Sort, MessageKey> = { move: "team.dashSortMove", wait: "team.dashSortWait" };
const STATUS_LABEL: Record<OverviewStatus, MessageKey> = {
  move: "team.dashStatusMove", asked: "team.dashStatusAsked", replied: "team.dashStatusReplied", waiting: "team.dashStatusWaiting", approved: "team.dashStatusApproved", declined: "team.dashStatusDeclined", building: "team.dashStatusBuilding", shipped: "team.dashStatusShipped",
};
export const stepLabel = (t: T, step: number) => (step >= OVERVIEW_STEP_COUNT ? t("team.dashStatusShipped") : overviewStepLabels()[step]);
// A case in a discussion is still waiting on its desk; the status says it is being talked over.
export const statusLabel = (t: T, r: DashRow, st: OverviewStatus) => (r.talk && (st === "waiting" || st === "replied") ? t("team.dashInDiscussion") : t(STATUS_LABEL[st]));
// Still running: open, or waiting on an answer to a question (the clock is paused, nothing is answered yet).
export const running = (r: DashRow) => r.open || r.paused;
export const PAGE_SIZE = 50;

export const deskNameOf = (t: T, d: DeskLabel) => d.role ?? t("overview.deskNone");
export const deskSubOf = (t: T, d: DeskLabel) => d.names.join(", ") + (d.more > 0 ? " " + t("overview.deskMore", { count: d.more }) : "") + (d.role !== null && d.names.length === 0 ? t("overview.deskVacant") : "");

type Picked = { status: ListStatus; filter: Filter; sort: Sort; sel: string | null; pg: { key: string; n: number } };

/** The table's rows for this viewer, filtered, sorted and cut to the page it is on. */
export function dashboardList(ctx: DemoContext, { status, filter, sort, sel, pg }: Picked) {
  const { seed, D, log, role, me, flag } = ctx;
  const P = seed.promiseDays;
  // With projects on, the table shows what is still moving; what was decided is one pick away in the
  // status menu: became a project, or declined.
  const split = flag("projects");
  const everyRow = D.cases.filter((c) => visibleTo(ctx, c)).map((c) => dashboardRow(c, P, me, log));
  const rows = split ? everyRow.filter((r) => inStatus(r.archive, status) || r.id === sel) : everyRow;
  const statusCount = (k: ListStatus) => everyRow.filter((r) => inStatus(r.archive, k)).length;
  const filters: Filter[] = role === "member" ? ["all", "move", "problem", "idea"] : ["all", "move", "problem", "idea", "mine"]; // every row is the employee's own
  // Your move: a question for you, or someone's case on your desk, waiting for your answer.
  const onMyDesk = (r: DashRow) => { const x = D.cases.find((k) => k.id === r.id); return !!x && onDeskOf(x, me); };
  const yourMove = (r: DashRow) => r.status === "move"
    || (!r.mine && r.open && (r.status === "waiting" || r.status === "replied") && onMyDesk(r));
  const shownStatus = (r: DashRow): OverviewStatus => (yourMove(r) ? "move" : r.status);
  const test: Record<Filter, (r: DashRow) => boolean> = {
    all: () => true, move: yourMove, problem: (r) => r.kind === "problem", idea: (r) => r.kind === "idea", mine: (r) => r.mine,
  };
  const shown = rows.filter(test[filter]).sort((a, b) => {
    if (running(a) !== running(b)) return running(a) ? -1 : 1;
    if (sort === "move" && yourMove(a) !== yourMove(b)) return yourMove(a) ? -1 : 1;
    return b.openDays - a.openDays;
  });
  const pageKey = [filter, sort, status].join("|");
  const lastPage = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const page = Math.min(pg.key === pageKey ? pg.n : 1, lastPage);
  const pageRows = pageOf(shown, page, PAGE_SIZE);
  const from = shown.length ? (page - 1) * PAGE_SIZE + 1 : 0, to = from + pageRows.length - (shown.length ? 1 : 0);
  return { split, rows, shown, statusCount, filters, yourMove, shownStatus, test, pageKey, lastPage, page, pageRows, from, to };
}

export type DashboardList = ReturnType<typeof dashboardList>;
