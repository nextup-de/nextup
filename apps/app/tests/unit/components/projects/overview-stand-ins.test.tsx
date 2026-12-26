// Remind, Follow and Leave on the Overview list have no event behind them yet (components/projects/overview/overviewListPrefs.ts).
// In a real company they would do nothing, so only the demo draws them.
import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { ChipPop } from "@/components/projects/overview/ChipPop";
import { More } from "@/components/projects/overview/More";
import type { RowCtx } from "@/components/projects/overview/rowCtx";
import type { OverviewItem } from "@/features/overview/items";
import { createT } from "@/i18n";

const item: OverviewItem = {
  id: "p1", path: "/projects/p1", key: "P-1", title: "Shorter queue", stage: { status: "running", done: 0, total: 2, blocked: 1 },
  desk: { name: "Kai", userId: "u1", you: false }, status: { what: "blocked", n: 1 }, yourMove: false, raisedDay: 0, updatedDay: 0,
};
const ctx = (standIns: boolean): RowCtx => ({
  t: createT("en"), f: String, locale: "en", q: "", ago: String, href: (p) => p, pop: { id: "p1", kind: "more" },
  toggle: vi.fn(), setPop: vi.fn(), open: vi.fn(), copy: vi.fn(), copied: null,
  prefs: { view: "list", sort: "needs", dir: "newest", reminded: [], followed: [] }, setPrefs: vi.fn(), standIns,
  items: [item], setPerson: vi.fn(), personLink: () => null,
});
const chip = (standIns: boolean) => html(h(ChipPop, { i: item, ctx: ctx(standIns), tone: "bad", text: "Blocked" }));
const menu = (standIns: boolean) => html(h(More, { i: item, ctx: ctx(standIns) }));

it("a real company sees no Remind, Follow or Leave, and keeps the rest", () => {
  expect(chip(false)).not.toContain("Remind");
  expect(chip(false)).toContain("?tab=activity");
  expect(menu(false)).not.toContain("Follow updates");
  expect(menu(false)).not.toContain("Leave project");
  expect(menu(false)).toContain("Ask Kai");
});

it("the demo keeps all three", () => {
  expect(chip(true)).toContain("Remind Kai");
  expect(menu(true)).toContain("Follow updates");
  expect(menu(true)).toContain("Leave project");
});
