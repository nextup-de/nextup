// The Projects Overview as one list (features/overview/items.ts): projects as items, their status chip, the
// pills, the search and the sort.
import { describe, expect, it } from "vitest";
import {
  deskStats, isShow, listedProject, projectItem, searchItems, showCounts, showItems, sortItems, urgency, type OverviewItem,
} from "@/features/overview/items";
import type { ReducedProject, Step } from "@/features/projects/types";

const DAY = 20;
const step = (column: Step["column"]) => ({ column, dropped: false }) as unknown as Step;

const project = (number: number, extra: Partial<ReducedProject> = {}) => ({
  id: "p" + number, number, title: "Project " + number, status: "running", lead: "D. Ferraro", leadUserId: "u-df",
  steps: [step("done"), step("doing"), step("todo")], baseline: null, checks: [], rewardDue: false, verdict: null,
  dueDay: null, overdue: false, escalated: null, openedDay: 2, history: [{ day: 2 }, { day: 18 }], ...extra,
}) as unknown as ReducedProject;

describe("projectItem", () => {
  it("counts the board and opens on the project's page", () => {
    const i = projectItem(project(2), DAY, null);
    expect(i.key).toBe("P-2");
    expect(i.stage).toEqual({ status: "running", done: 1, total: 3, blocked: 0 });
    expect(i.path).toBe("/projects/p2");
  });

  it("is your move when you lead it and a move is open; blocked before late; recognised and verdicts after", () => {
    expect(projectItem(project(5, { leadUserId: "me" }), DAY, "me").status.what).toBe("yourMove");
    expect(projectItem(project(2, { steps: [step("blocked"), step("todo")], overdue: true, dueDay: 18 }), DAY, "me").status).toEqual({ what: "blocked", n: 1 });
    expect(projectItem(project(4, { status: "planning", overdue: true, dueDay: 17 }), DAY, null).status).toEqual({ what: "late", n: 3 });
    expect(projectItem(project(1, { status: "recognised" }), DAY, null).status.what).toBe("recognised");
    expect(projectItem(project(3, { status: "measuring", verdict: "better" }), DAY, null).status).toEqual({ what: "verdict", verdict: "better" });
  });

  it("puts a late move on the desk it went up to", () => {
    const i = projectItem(project(6, { escalated: { to: "Plant manager" } as ReducedProject["escalated"] }), DAY, "u-df");
    expect(i.desk).toEqual({ name: "Plant manager", userId: null, you: false });
  });
});

describe("what the page lists", () => {
  it("lists every project but a stopped one", () => {
    expect(listedProject(project(1, { status: "stopped" }))).toBe(false);
    expect(listedProject(project(1, { status: "recognised" }))).toBe(true);
  });
});

describe("pills, search and sort", () => {
  const vogel = { lead: "T. Vogel", leadUserId: "u-tv" };
  const items: OverviewItem[] = [
    projectItem(project(7, { ...vogel, title: "Rework on the housing", overdue: true, dueDay: 12 }), DAY, "me"),
    projectItem(project(8, { ...vogel, title: "Night shift parts, line 3", dueDay: 21 }), DAY, "me"),
    projectItem(project(9, { ...vogel, title: "Changeover sheet", status: "planning", dueDay: 24 }), DAY, "me"),
    projectItem(project(5, { leadUserId: "me", title: "Tool cart on line 3" }), DAY, "me"),
    projectItem(project(1, { status: "recognised", title: "Bundle new-hire access", history: [{ day: 1 }] as ReducedProject["history"] }), DAY, "me"),
  ];
  const ids = (list: OverviewItem[]) => list.map((i) => i.id);

  it("counts and filters by pill", () => {
    expect(showCounts(items)).toEqual({ all: 5, move: 1 });
    expect(ids(showItems(items, "move"))).toEqual(["p5"]);
  });

  it("knows only its two pills: an address from when ideas were listed shows all", () => {
    expect(["all", "move", "ideas", "projects", null].map(isShow)).toEqual([true, true, false, false, false]);
  });

  it("searches every word across title, key and desk", () => {
    expect(ids(searchItems(items, "line 3"))).toEqual(["p8", "p5"]);
    expect(ids(searchItems(items, "p-1"))).toEqual(["p1"]);
    expect(ids(searchItems(items, "vogel housing"))).toEqual(["p7"]);
    expect(searchItems(items, "  ")).toHaveLength(5);
  });

  it("puts what needs you first: your move, late, the earliest due day, then the rest", () => {
    expect(ids(sortItems(items, "needs"))).toEqual(["p5", "p7", "p8", "p9", "p1"]);
    expect(items.map(urgency)).toEqual([1, 2, 2, 0, 2]);
  });

  it("sorts by a column, newest or oldest first", () => {
    expect(sortItems(items, "updated").at(-1)?.id).toBe("p1");
    expect(sortItems(items, "updated", "oldest")[0].id).toBe("p1");
    expect(sortItems(items, "name").map((i) => i.title)[0]).toBe("Bundle new-hire access");
    expect(sortItems(items, "stage").map((i) => i.stage.status)).toEqual(["planning", "running", "running", "running", "recognised"]);
  });

  it("counts a person's desk for the person card", () => {
    expect(deskStats(items, "T. Vogel")).toEqual({ held: 3, late: 1 });
  });
});
