// Musterwerk's working day on the way from idea to project since 30 Nov 2026 (Kevin, nextup#1046; features/demo/life/steps.ts, draft.ts): the desk
// asks one to three approvers, and sometimes a colleague, as steps before it decides; they answer on later days; the desk's yes comes last and opens
// the draft, which its lead sets up before it starts. An approver's no makes the desk reject the idea with what would make it a yes; its raiser
// changes it and sends it again. Sixty working days played through the reducer, every event checked against the rights the app checks.
import { describe, expect, it } from "vitest";
import { meFor, type SeatRow } from "@/features/auth/identity";
import type { Role } from "@/config/roles";
import type { CaseEvent, EventLog } from "@/features/cases/events";
import { mayAppend } from "@/features/cases/permissions";
import { reduce, type ReduceSeed, type State } from "@/features/cases/reducer";
import { currentSteps, STEP_REMIND_DAYS, yesBlockedBy } from "@/features/cases/steps";
import { DEFAULT_CALENDAR, type ClockSpec } from "@/features/clock";
import { approvalDues } from "@/features/clock/kinds/approval";
import { LOCAL_SEED } from "@/features/demo";
import { lifeDay, type LifeEvent, type LifePerson, type LifeRoute } from "@/features/demo/life/plan";

const PROMISE = 5;
const KEYS = ["maintenance", "quality", "safety", "process"];
const owners: LifePerson[] = KEYS.map((k, i) => ({ id: `u_o${i}`, name: `Owner ${k}`, dept: k, role: "leader" }));
const members: LifePerson[] = Array.from({ length: 12 }, (_, i) => ({ id: `u_m${i}`, name: `Member ${i}`, dept: KEYS[i % KEYS.length], role: "member" }));
// The plant manager every desk reports to, like Kevin Schmid on Musterwerk's Werkleiter desk.
const plant: LifePerson = { id: "u_plant", name: "Werkleiter", dept: "plant", role: "leader" };
const people = [...owners, plant, ...members];
const routes: LifeRoute[] = KEYS.map((key, i) => ({ key, holderId: `seat_${i}`, owner: owners[i] }));
const SEATS: SeatRow[] = [
  ...KEYS.map((_, i) => ({ id: `seat_${i}`, roleId: `role_${i}`, label: owners[i].name, userId: owners[i].id, sort: i })),
  { id: "seat_plant", roleId: "role_plant", label: plant.name, userId: plant.id, sort: 9 },
];
const template = LOCAL_SEED.routes[0];
const SEED: ReduceSeed = {
  cases: [], ideas: [], problems: [], promiseDays: PROMISE,
  routes: KEYS.map((key, i) => ({ ...template, id: key, owner: { name: owners[i].name, role: "Leiter", dept: key }, ownerSeatId: `seat_${i}`, ownerRoleId: `role_${i}`, deputySeatId: null, deputyRoleId: null })),
  seats: SEATS,
  roles: [
    { id: "role_plant", orgUnitId: "plant", reportsToId: null, title: "Werkleiter" },
    ...KEYS.map((key, i) => ({ id: `role_${i}`, orgUnitId: key, reportsToId: "role_plant", title: `Leiter ${key}` })),
  ],
  clock: { mode: "workdays", calendar: DEFAULT_CALENDAR } as ClockSpec,
};
const isoOf = (day: number) => new Date(Date.UTC(2026, 0, 1) + day * 86_400_000).toISOString().slice(0, 10);
const toEvent = (e: LifeEvent, day: number): CaseEvent => ({ id: e.id, ts: 0, day, type: e.type, actor: e.actor, actorUserId: e.actorUserId, target: e.targetId, payload: e.payload }) as CaseEvent;

// Julia Rossi (a member) and the plant manager are the demo accounts; the safety desk is a real person's. All three acted in the app.
const FOCUS = new Set([plant.id, members[1].id]);
const REAL = owners[2].id;
const HUMANS = new Set([...FOCUS, REAL]);

type Day = { day: number; before: State; events: LifeEvent[] };
/** Play `days` working days; returns each day's state before its events, the events, and the final log. */
function play(days: number): { days: Day[]; log: CaseEvent[]; state: State } {
  const log: CaseEvent[] = [];
  const out: Day[] = [];
  for (let day = 1; day <= days; day++) {
    const before = reduce(SEED, { events: log, day } as EventLog);
    const events = lifeDay({ slug: "mw", iso: isoOf(day), today: day, state: before, promiseDays: PROMISE, routes, people, humans: HUMANS, focus: FOCUS });
    out.push({ day, before, events });
    log.push(...events.map((e) => toEvent(e, day)));
  }
  return { days: out, log, state: reduce(SEED, { events: log, day: days } as EventLog) };
}
const DAYS = 60;
const run = play(DAYS);
const written = run.days.flatMap((d) => d.events.map((e) => ({ ...e, day: d.day })));
const ofType = (type: string) => written.filter((e) => e.type === type);
const actor = (userId: string) => {
  const p = people.find((x) => x.id === userId)!;
  return { role: p.role as Role, userId, me: meFor(userId, SEATS), name: p.name, handle: null };
};

describe("Musterwerk's ideas on the way to a project", () => {
  const adds = ofType("case.step.added");
  /** The approval steps the desk asked, per idea and round. */
  const rounds = new Map<string, typeof adds>();
  for (const e of adds.filter((x) => x.payload.stepKind === "approval")) {
    const kase = run.state.cases.find((c) => c.id === e.targetId)!;
    const key = `${e.targetId}:${kase.steps.find((s) => s.id === e.id)!.round}`;
    rounds.set(key, [...(rounds.get(key) ?? []), e]);
  }

  it("asks one to three approvers as steps, never the desk, the raiser or a real person, and sometimes a colleague to check", () => {
    expect(rounds.size).toBeGreaterThan(10);
    for (const asked of rounds.values()) {
      expect(asked.length).toBeGreaterThanOrEqual(1);
      expect(asked.length).toBeLessThanOrEqual(3);
      const kase = run.state.cases.find((c) => c.id === asked[0].targetId)!;
      for (const e of asked) expect([e.actorUserId, kase.fromUserId, REAL]).not.toContain(e.payload.toUserId);
    }
    // Rounds of one and of two; three only when the plant manager (a demo account, asked one idea at a time) is free.
    const sizes = new Set([...rounds.values()].map((x) => x.length));
    expect(sizes).toContain(1);
    expect(sizes).toContain(2);
    expect(adds.some((e) => e.payload.toUserId === plant.id)).toBe(true);
    expect(adds.some((e) => e.payload.stepKind === "check")).toBe(true);
    // Nothing starts the old approval run any more.
    expect(ofType("case.provisional")).toEqual([]);
    expect(ofType("case.approval")).toEqual([]);
  });

  it("writes only what the person it is written as may write, and never writes as a real person or a demo account", () => {
    expect(written.filter((e) => e.actorUserId !== null && HUMANS.has(e.actorUserId))).toEqual([]);
    const log: CaseEvent[] = [];
    for (const d of run.days) {
      for (const e of d.events) {
        const state = reduce(SEED, { events: log, day: d.day } as EventLog);
        if (e.type !== "case.raised") expect(mayAppend(actor(e.actorUserId!), { type: e.type, target: e.targetId, payload: e.payload }, state), `${e.type} ${e.idemKey}`).toEqual({ ok: true });
        log.push(toEvent(e, d.day));
      }
    }
  });

  it("says yes only once every step is done, which opens the draft; its lead sets it up before it starts", () => {
    const yeses = ofType("case.decided").filter((e) => e.payload.answer === "yes" && e.payload.projectId !== undefined);
    expect(yeses.length).toBeGreaterThan(5);
    for (const e of yeses) {
      const before = run.days.find((d) => d.day === e.day)!.before.cases.find((c) => c.id === e.targetId)!;
      expect(yesBlockedBy(before)).toBeNull();
      const p = run.state.projects.find((x) => x.id === e.payload.projectId)!;
      expect(p.draft).toBe(true);
      expect(p.openedDay).toBe(e.day);
    }
    const started = run.state.projects.filter((p) => p.draft && p.startedDay !== null);
    expect(started.length).toBeGreaterThan(5);
    for (const p of started) {
      expect(p.leadState).toBe("taken");
      expect(p.goal).not.toBeNull();
      expect(p.baseline).not.toBeNull();
      expect(p.invites.length + p.memberUserIds.length).toBeGreaterThan(0);
      expect(p.startedDay! - p.openedDay).toBeGreaterThanOrEqual(3); // set up over several working days, not at once
    }
    expect(ofType("project.lead.answered").length).toBeGreaterThan(3);
    expect(ofType("project.baseline.confirmed").length).toBeGreaterThan(3);
    expect(started.some((p) => p.sponsorUserId !== null)).toBe(true);
  });

  it("an approver's no makes the desk reject the idea with what would make it a yes; its raiser changes it and sends it again", () => {
    const noes = ofType("case.step.answered").filter((e) => e.payload.stepAnswer === "no");
    expect(noes.length).toBeGreaterThan(2);
    for (const e of noes) expect((e.payload.text as string).length).toBeGreaterThanOrEqual(8);
    const rejects = ofType("case.decided").filter((e) => e.payload.answer === "no" && noes.some((n) => n.targetId === e.targetId && n.day < e.day));
    expect(rejects.length).toBeGreaterThan(1);
    for (const e of rejects) expect((e.payload.changeIf as string).length).toBeGreaterThan(0);
    const resends = ofType("case.reopened").filter((e) => e.payload.why === "resent");
    expect(resends.length).toBeGreaterThan(0);
    for (const e of resends) {
      const kase = run.state.cases.find((c) => c.id === e.targetId)!;
      expect(e.actorUserId).toBe(kase.fromUserId);
      expect(written.some((x) => x.type === "case.revised" && x.targetId === e.targetId && x.day === e.day)).toBe(true);
    }
  });

  it("has slow people the clock reminds once, and asks a demo account one idea at a time", () => {
    const reminded = run.days.flatMap((d) => approvalDues(d.before, d.day, () => null).filter((due) => due.kind === "step").map((due) => due.stepId ?? ""));
    const answeredLate = ofType("case.step.answered").filter((e) => reminded.includes(e.payload.stepId as string));
    expect(answeredLate.length).toBeGreaterThan(0);
    for (const e of answeredLate) {
      const st = run.state.cases.find((c) => c.id === e.targetId)!.steps.find((s) => s.id === e.payload.stepId)!;
      expect(e.day - st.day).toBeGreaterThan(STEP_REMIND_DAYS);
    }
    for (const d of run.days) {
      const waiting = d.before.cases.flatMap((c) => (c.decided === null ? currentSteps(c).filter((s) => s.kind === "approval" && s.answer === null && s.toUserId === plant.id) : []));
      expect(waiting.length, `day ${d.day}`).toBeLessThanOrEqual(1);
    }
  });

  it("keeps every stage in view: on a desk, waiting on steps, rejected and back with its raiser, a draft in setup, running", () => {
    for (const d of run.days.filter((x) => x.day >= 20)) {
      const s = d.before;
      const stages = {
        desk: s.cases.some((c) => c.open && c.decided === null && c.assigneeSeatId !== "seat_2"),
        waiting: s.cases.some((c) => c.decided === null && currentSteps(c).some((st) => st.answer === null)),
        // A reject is not final: every rejected idea is back with its raiser, who may change it and send it again.
        back: s.cases.some((c) => c.decided?.answer === "no" && c.withdrawn === null),
        setup: s.projects.some((p) => p.draft && p.status === "planning"),
        running: s.projects.some((p) => p.status === "running"),
      };
      expect(stages, `day ${d.day}`).toEqual({ desk: true, waiting: true, back: true, setup: true, running: true });
    }
  });
});
