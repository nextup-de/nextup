// The item open in the inbox: what each move on a case does, what it says is in motion, and why it recommends its move.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { caseItem } from "@/components/inbox/open-item/caseItem";
import type { OpenItemContext } from "@/components/inbox/open-item/facts";
import { emptyLog } from "@/features/cases/events";
import { reduce, type ReducedCase } from "@/features/cases/reducer";
import { LOCAL_SEED } from "@/features/demo";
import { createT } from "@/i18n";

const S = reduce(LOCAL_SEED, { events: [], day: 0 });
const ME = "u-desk";
const base: ReducedCase = {
  ...S.cases[0], id: "c-open", title: "Shared jig drawer", from: "Ann", fromUserId: "u-ann", assigneeRoleId: "r-desk",
  status: "open", open: true, question: null, discussion: null, escalated: null, handed: [], decided: null, history: [],
};
const spies = { openSheet: vi.fn(), showToast: vi.fn(), accept: vi.fn(() => "p-new"), decide: vi.fn(), push: vi.fn() };

function open(c: Partial<ReducedCase>, { projects = true, viewing = false } = {}) {
  const look = {
    seed: LOCAL_SEED, tenant: { demoTools: true }, S, log: emptyLog(), role: "leader", me: { userId: ME, seatIds: [], roleIds: ["r-desk"] },
    actor: "Desk", actorUserId: ME, f: (day: number) => `day ${day}`, href: (path: string) => "/acme" + path,
    flag: (key: string) => key === "discussion" || (key === "projects" && projects),
  } as unknown as OpenItemContext["look"];
  const act = { accept: spies.accept, decide: spies.decide, comment: vi.fn() } as unknown as OpenItemContext["act"];
  return caseItem({ look, act, openSheet: spies.openSheet, showToast: spies.showToast, t: createT("en"), locale: "en", now: new Date("2026-12-01T10:00:00Z") }, { ...base, ...c },
    { viewing, onClose: () => undefined, push: spies.push });
}
const discussion = {
  startedDay: 0, by: "Dee", byUserId: "u-dee", invited: ["Kim"], invitedUserIds: [ME], declinedUserIds: [], missing: "the cost",
  rounds: [], round: 1, ready: false, lastDay: 9,
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("window", { sessionStorage: { setItem: vi.fn() }, open: vi.fn(() => null) });
});

describe("the moves of an open case", () => {
  it("open their sheet, and Pass on names who takes over", () => {
    const { onDecide } = open({ route: null });
    for (const key of ["no", "ask", "discuss", "checkin", "invite", "merge"]) {
      onDecide(key);
      expect(spies.openSheet).toHaveBeenLastCalledWith(key, "c-open");
    }
    onDecide("hand");
    expect(spies.openSheet).toHaveBeenLastCalledWith("hand", "c-open", { picked: createT("en")("leader.triageDesk") });
  });

  it("a yes opens the project sheet, or decides at once while the company has no projects", () => {
    open({ steps: [], routeId: null }, { projects: true }).onDecide("yesWith");
    expect(spies.openSheet).toHaveBeenLastCalledWith("accept", "c-open");
    open({}, { projects: false }).onDecide("yes");
    expect(spies.decide).toHaveBeenCalledWith("c-open", "yes");
    open({}, { projects: false }).onDecide("yesWith");
    expect(spies.openSheet).toHaveBeenCalledTimes(1);
  });

  it("a PDF whose window the browser blocks does nothing", () => {
    expect(() => open({}).onDecide("pdf")).not.toThrow();
  });
});

describe("what is in motion", () => {
  it("a question that is out names the question and pauses the promise", () => {
    const question = { by: "Desk", byUserId: ME, text: "Who pays?", day: 3, answer: null, unanswered: null } as ReducedCase["question"];
    const item = open({ status: "asked", question });
    expect(item.status?.label).toBe(createT("en")("leader.questionOut"));
    expect(item.status?.lines[0]).toContain("Who pays?");
    expect(item.idea.badge).toBe(createT("en")("leader.badgePaused"));
  });

  it("somebody asked for their view sees who asked and gets no moves", () => {
    const item = open({ status: "discussion", discussion }, { viewing: true });
    expect(item.status?.label).toBe(createT("en")("leader.askedForView"));
    expect(item.status?.lines.join(" ")).toContain("Dee");
    expect(item.status?.lines.join(" ")).toContain("the cost");
    expect(item.brief.actions).toEqual([]);
    expect(item.advice).toBeNull();
  });
});
