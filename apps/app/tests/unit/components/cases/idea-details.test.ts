// The details of an idea are stored as "*Label* text" lines (features/ideas/prompts.ts). Every place that shows an idea's whole text
// shows them as "Label: text": nobody should read the asterisks, and nothing stored is changed for it.
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import { CompareDialog } from "@/components/cases/CompareDialog";
import { BackDiff } from "@/components/cases/IdeaStepsBack";
import { VersionsPanel } from "@/components/dashboard/shared/VersionsPanel";
import { CaseChats } from "@/components/dashboard/team/CaseChats";
import { InboxRow } from "@/components/inbox/InboxRow";
import { OriginPanel } from "@/components/projects/ProjectOrigin";
import type { CaseEvent } from "@/features/cases/events";
import { reduce, type ReducedCase } from "@/features/cases/reducer";
import { dashboardRow } from "@/features/cases/rows";
import { LOCAL_SEED } from "@/features/demo";
import type { InboxItem } from "@/features/inbox";
import type { ReducedProject } from "@/features/projects/types";
import { I18nProvider } from "@/i18n/client";

const mocks = vi.hoisted(() => ({ ctx: {} as Record<string, unknown>, chats: [] as { more: { opening: { card: { text: string } } }[] }[] }));
vi.mock("@/components/workspace/contexts", async (load) => (await import("../../../helpers/workspace")).partsFrom(await load(), () => mocks.ctx));
vi.mock("@/components/dashboard/team/OverviewChats", () => ({ OverviewChats: (p: (typeof mocks.chats)[number]) => { mocks.chats.push(p); return null; } }));

const V1 = "Reports get lost.\n*Impact* Fewer repeats", V2 = "Reports get lost at shift change.\n*Impact* No repeats";
const ev = (id: string, type: CaseEvent["type"], payload: CaseEvent["payload"], actorUserId = "u-raiser", actor = "J. Schmidt"): CaseEvent =>
  ({ id, ts: Number(id.slice(1)), day: 0, actor, actorUserId, type, target: "x1", payload });
const log = { day: 0, events: [
  ev("e1", "case.raised", { kind: "idea", title: "A reporting screen", body: V1, routeId: null, visibility: "everyone" }),
  ev("e2", "case.step.added", { stepKind: "approval", to: "L. Brandt", toUserId: "u-brandt" }, "u-desk", "T. Vogel"),
  ev("e3", "case.revised", { body: V2 }),
] };
const S = reduce(LOCAL_SEED, log);
const c = S.cases.find((x) => x.id === "x1") as ReducedCase;
const me = { userId: "u-raiser", seatIds: [], roleIds: [] };
const render = (node: React.ReactNode) => renderToStaticMarkup(h(I18nProvider, { locale: "en", children: node }));
/** The text a person reads, without the tags. */
const read = (node: React.ReactNode) => render(node).replace(/<[^>]+>/g, "");

beforeEach(() => {
  mocks.chats = [];
  mocks.ctx = {
    S, log, seed: LOCAL_SEED, D: S, me, actorUserId: me.userId, persona: { who: "J. Schmidt" }, role: "member", ready: true, locale: "en", f: String,
    flag: () => true, href: (to: string) => to, act: {}, showToast: vi.fn(), openSheet: vi.fn(), tenant: { slug: "demo", actorLabels: {} },
  };
});

it("the case is stored with its asterisks", () => {
  expect(c.versions.map((v) => v.body)).toEqual([V1, V2]);
});

it("a project's origin: the idea and its versions", () => {
  const text = read(h(OriginPanel, { p: { id: "p1", sources: ["x1"] } as unknown as ReducedProject }));
  expect(text).toContain("Impact: Fewer repeats");
  expect(text).toContain("Impact: No repeats");
  expect(text).not.toContain("*");
});

it("the earlier versions of an idea in a discussion", () => {
  const text = read(h(VersionsPanel, { c, mine: false }));
  expect(text).toContain("Impact: Fewer repeats");
  expect(text).not.toContain("*");
});

it("two versions side by side", () => {
  const compared = read(h(CompareDialog, { c, from: 1, onClose: vi.fn() }));
  expect(compared).toContain("Impact: Fewer repeats");
  expect(compared).not.toContain("*");
  const back = read(h(BackDiff, {
    b: { kind: "answered", by: "J. Schmidt", day: 0, ts: 3, text: null, now: c.versions[1], before: c.versions[0], changed: { title: false, body: true } },
  }));
  expect(back).toContain("Impact: Fewer repeats");
  expect(back).toContain("Impact: No repeats");
  expect(back).not.toContain("*");
});

it("the idea at the head of its chats", () => {
  render(h(CaseChats, {
    c, row: dashboardRow(c, 5, me, log), yourMove: false, talk: { name: "T. Vogel", sub: "" }, canAnswer: false, feed: { supporters: 0, sentiment: "" },
    messages: { teamsOn: false } as Parameters<typeof CaseChats>[0]["messages"], profileOf: () => null, ideaPath: "/idea", inPage: false,
  }));
  const texts = mocks.chats[0].more.map((m) => m.opening.card.text);
  expect(texts.length).toBeGreaterThan(0);
  for (const text of texts) expect(text).toBe("Reports get lost at shift change.\nImpact: No repeats");
});

it("an idea's lines in the inbox", () => {
  const item = { id: "i1", kind: "case", caseId: "x1", title: c.title, dueDay: null, late: false, dueSoon: false, href: "/idea?id=x1" } as unknown as InboxItem;
  const text = read(h(InboxRow, { i: item, ask: "decide", cid: null, factText: "", choosable: false, blocked: false, checked: false, onToggle: vi.fn(), pick: vi.fn() }));
  expect(text).toContain("Impact: No repeats");
  expect(text).not.toContain("*");
});
