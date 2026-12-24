// The Projects sidebar (features/projects/sidebar.ts): which projects layer 1 lists, and the editable
// list of pages in layer 2.
import { describe, expect, it } from "vitest";
import { NO_PAGES, addPage, addTab, removeTab, shownTabs, mayReviseIdea, caseIdAt, daysLate, mayEditIdeaPages, movePage, pageList, projectIdAt, removePage, ringOf, sidebarProjects, updatePage } from "@/features/projects/sidebar";
import type { ReducedProject } from "@/features/projects/types";

const proj = (number: number, status: ReducedProject["status"], overdue = false, title = "P" + number) =>
  ({ id: "p" + number, number, status, overdue, title, dueDay: overdue ? 10 : null }) as ReducedProject;

const keys = (s: Parameters<typeof pageList>[0]) => pageList(s).map((e) => (e.kind === "tab" ? e.key : e.page.id));

describe("projectIdAt", () => {
  it("finds one project's page, not the area's other pages", () => {
    expect(projectIdAt("/projects/abc")).toBe("abc");
    expect(projectIdAt("/projects/abc/")).toBe("abc");
    expect(projectIdAt("/projects")).toBeNull();
    expect(projectIdAt("/projects/collaboration")).toBeNull();
    expect(projectIdAt("/projects/progress")).toBeNull();
    expect(projectIdAt("/decisions")).toBeNull();
  });
});

describe("sidebarProjects", () => {
  it("puts late ones first, then running, measuring, planning, measured, and leaves stopped ones out", () => {
    const list = [proj(1, "planning"), proj(2, "measured"), proj(3, "running"), proj(4, "stopped"), proj(5, "measuring"), proj(6, "planning", true)];
    expect(sidebarProjects(list).map((p) => p.number)).toEqual([6, 3, 5, 1, 2]);
  });

  it("filters by title", () => {
    expect(sidebarProjects([proj(1, "running", false, "Line-stop alerts"), proj(2, "running", false, "Gloves")], "glo").map((p) => p.number)).toEqual([2]);
  });

  it("draws a recognised project as measured and counts late days", () => {
    expect(ringOf("recognised")).toBe("measured");
    expect(daysLate({ overdue: true, dueDay: 10 }, 12)).toBe(2);
    expect(daysLate({ overdue: false, dueDay: 10 }, 12)).toBe(0);
  });
});

describe("project pages", () => {
  it("starts with the standard pages (the seven tabs, Agent included)", () => {
    expect(keys(NO_PAGES)).toEqual(["overview", "board", "team", "results", "activity", "files", "agent"]);
  });

  it("adds a page at the end, renames it and keeps the old title when the new one is empty", () => {
    let s = addPage(NO_PAGES, "checklist", "c1", "Checklist");
    expect(keys(s).at(-1)).toBe("c1");
    expect(s.pages[0]).toMatchObject({ kind: "checklist", icon: "checklist", title: "Checklist" });
    s = updatePage(s, "c1", { title: "Pilot checklist" });
    s = updatePage(s, "c1", { title: "  " });
    expect(s.pages[0].title).toBe("Pilot checklist");
  });

  it("moves any page by dragging, standard ones too", () => {
    let s = addPage(NO_PAGES, "page", "x", "Supplier contacts");
    s = movePage(s, "x", "board");
    expect(keys(s)).toEqual(["overview", "x", "board", "team", "results", "activity", "files", "agent"]);
    s = movePage(s, "overview", null);
    expect(keys(s).at(-1)).toBe("overview");
  });

  it("deletes a custom page but never a standard one", () => {
    const s = addPage(NO_PAGES, "link", "l", "Jira");
    expect(keys(removePage(s, "l"))).not.toContain("l");
    expect(removePage(s, "board")).toBe(s);
  });
});

describe("ideas in the sidebar", () => {
  it("finds an idea's page", () => {
    expect(caseIdAt("/cases/c7")).toBe("c7");
    expect(caseIdAt("/cases")).toBeNull();
  });

  it("lets everyone signed in who can open an idea edit its pages, an employee as much as a team lead", () => {
    expect(mayEditIdeaPages({ userId: "u5" })).toBe(true);
    expect(mayEditIdeaPages({ userId: null })).toBe(false);
  });

  it("lets the raiser revise an open idea and, until its project is done, one after its yes, as the project lead may; nobody else, never after a no", () => {
    const idea = { id: "c1", fromUserId: "u5", withdrawn: null };
    const projects = [{ sources: ["c1"], leadUserId: "u7", status: "running" }];
    expect(mayReviseIdea({ ...idea, decided: null }, "u5", projects)).toBe(true);
    expect(mayReviseIdea({ ...idea, decided: null }, "u7", projects)).toBe(false);
    expect(mayReviseIdea({ ...idea, decided: { answer: "yes" } }, "u7", projects)).toBe(true);
    expect(mayReviseIdea({ ...idea, decided: { answer: "yes" } }, "u5", projects)).toBe(true);
    expect(mayReviseIdea({ ...idea, decided: { answer: "yes" } }, "u5", [{ ...projects[0], status: "measuring" }])).toBe(false);
    expect(mayReviseIdea({ ...idea, decided: { answer: "yes" } }, "u9", projects)).toBe(false);
    expect(mayReviseIdea({ ...idea, decided: { answer: "no" } }, "u7", projects)).toBe(false);
    expect(mayReviseIdea({ ...idea, decided: null, withdrawn: { day: 1 } }, "u5", projects)).toBe(false);
    expect(mayReviseIdea({ ...idea, decided: null }, null, projects)).toBe(false);
  });

  // An idea's pages: its Idea and its Files; Chats is one its people add.
  const IDEA_TABS = ["overview", "files"];
  const IDEA_EXTRA_TABS = ["chats"];

  it("gives an idea its Idea and Files, and Chats only once its people add it", () => {
    const added = addTab(NO_PAGES, "chats", IDEA_TABS);
    expect(shownTabs(NO_PAGES, IDEA_TABS, IDEA_EXTRA_TABS)).toEqual(["overview", "files"]);
    expect(shownTabs(added, IDEA_TABS, IDEA_EXTRA_TABS)).toEqual(["overview", "files", "chats"]);
    expect(shownTabs(removeTab(added, "chats"), IDEA_TABS, IDEA_EXTRA_TABS)).toEqual(["overview", "files"]);
  });

  it("gives an idea Overview, Files and Chats, and adds pages after them", () => {
    const s = addPage(NO_PAGES, "page", "n", "Notes", IDEA_TABS);
    expect(pageList(s, IDEA_TABS).map((e) => (e.kind === "tab" ? e.key : e.page.id))).toEqual(["overview", "files", "n"]);
    expect(pageList(movePage(s, "n", "files", IDEA_TABS), IDEA_TABS).map((e) => (e.kind === "tab" ? e.key : e.page.id))).toEqual(["overview", "n", "files"]);
  });
});
