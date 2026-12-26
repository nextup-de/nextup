// What a colleague's browser gets of people under a handle (features/cases/veil/out.ts): which label hides an id, which scope it is made for, and
// which acts go out by name because they say themselves who did them.
import { describe, expect, it } from "vitest";
import type { CaseEvent, EventPayload } from "@/features/cases/events";
import { AGENT_EVENT_TYPES } from "@/features/cases/events/agent";
import { PROJECT_EVENT_TYPES } from "@/features/cases/events/project";
import { latestActivity } from "@/features/cases/feed";
import { affectedOn } from "@/features/cases/selectors";
import type { VeilSeed } from "@/features/cases/veil/facts";
import { veiledId } from "@/features/cases/veil/id";
import { NAMED_PROJECT_ACTS, veil } from "@/features/cases/veil/out";
import type { SeedCase } from "@/features/company/types";
import type { SeedProject } from "@/features/projects/types";

const H = "Anonymous #4471", J = "u_jonas", K = "u_kim", LEAD = "u_lars";
const NAMES: Record<string, string> = { [J]: "Jonas Schmidt", [K]: "Kim Weber" };
const NONE: VeilSeed = { cases: [], ideas: [], projects: [], personas: [] };
/** A readable stand-in for the server's keyed digest: 32 hex characters that say scope and person. */
const idFor = (scope: string, userId: string) => veiledId([...`${scope}/${userId}`].map((c) => c.charCodeAt(0).toString(16)).join("").padEnd(32, "0").slice(0, 32));
let n = 0;
const ev = (type: CaseEvent["type"], target: string, actor: string, actorUserId: string | null, payload: EventPayload = {}): CaseEvent =>
  ({ id: `e${++n}`, ts: n, day: 1, type, target, actor, actorUserId, payload });
const out = (events: CaseEvent[], { seed = NONE, viewerId = "u_viewer", seated = [] as string[] } = {}) =>
  veil(events, seed, { viewerId, idFor, seated: new Set(seated), nameOf: (id) => NAMES[id] ?? null });
const raised = (id: string, by = J, label = H) => ev("case.raised", id, label, by, { title: id });
const yes = (id: string, project: string) => ev("case.decided", id, "Lars Sander", LEAD, { answer: "yes", projectId: project, lead: "Lars Sander", leadUserId: LEAD });
const joins = (project: string) => ev("project.member", project, "Lars Sander", LEAD, { name: NAMES[J], userId: J, on: true });

describe("the label beside an id decides", () => {
  it("a handle hides it, a name shows it, and the viewer keeps their own", () => {
    const events = [raised("c1"), raised("c2", J, NAMES[J]), ev("case.commented", "c1", "Anonymous #5512", K, { text: "x" })];
    expect(out(events).events.map((e) => e.actorUserId)).toEqual([idFor("c1", J), J, idFor("c1", K)]);
    expect(out(events, { viewerId: J }).events.map((e) => e.actorUserId)).toEqual([J, J, idFor("c1", K)]);
  });

  it("in lists and in fields without a label the raiser's id is hidden, a picked colleague's is not", () => {
    const events = [ev("case.raised", "c1", H, J, { title: "t", visibility: "custom", seenByUserIds: [J, LEAD] }), ev("clock.due", "c1", "system:clock", null, { userId: J, kind: "question" })];
    const [first, due] = out(events).events;
    expect(first.payload.seenByUserIds).toEqual([idFor("c1", J), LEAD]);
    expect(due.payload.userId).toBe(idFor("c1", J));
  });

  it("a reminder of a step names whom the step asks as the step does", () => {
    const step = ev("case.step.added", "c1", "Lars Sander", LEAD, { stepKind: "check", to: NAMES[K], toUserId: K });
    const events = [raised("c1"), ev("case.commented", "c1", "Anonymous #5512", K, { text: "x" }), step, ev("clock.due", "c1", "system:clock", null, { stepId: step.id, userId: K })];
    expect(out(events).events.map((e) => e.payload.toUserId ?? e.payload.userId)).toEqual([undefined, undefined, K, K]);
  });
});

describe("a project with several source ideas", () => {
  const events = [
    raised("c1"), raised("c2", K, "Anonymous #5512"), raised("c3"), yes("c1", "p1"), yes("c2", "p1"),
    ev("project.commented", "p1", H, J, { text: "a" }), ev("project.commented", "p1", "Anonymous #5512", K, { text: "b" }), ev("project.commented", "p1", "Anonymous #9", "u_new", { text: "c" }),
  ];
  it("keeps each author's id of their own idea, and gives anybody else one of the project", () => {
    expect(out(events).events.slice(-3).map((e) => e.actorUserId)).toEqual([idFor("c1", J), idFor("c2", K), idFor("p1", "u_new")]);
    expect(out(events).events[2].actorUserId).toBe(idFor("c3", J));
  });
});

describe("an act that says who did it", () => {
  const opened = [raised("c1"), yes("c1", "p1"), joins("p1")];
  const last = (e: CaseEvent, before: CaseEvent[] = opened, seated: string[] = []) => { const x = out([...before, e], { seated }).events.at(-1)!; return [x.actor, x.actorUserId]; };
  const byName = [NAMES[J], J], hidden = [H, idFor("c1", J)];

  it("goes out by name: a step taken on, an invitation answered, a step answered", () => {
    expect(last(ev("project.step.added", "p1", H, J, { stepId: "s", text: "x", owner: NAMES[J], ownerUserId: J }))).toEqual(byName);
    expect(last(ev("project.invite.answered", "p1", H, J, { userId: J, take: true }))).toEqual(byName);
    const step = ev("case.step.added", "c2", "Lars Sander", LEAD, { stepKind: "approval", to: NAMES[J], toUserId: J });
    expect(last(ev("case.step.answered", "c2", H, J, { stepId: step.id, stepAnswer: "yes" }), [step])).toEqual(byName);
  });

  it("goes out by name: an approval, by whoever holds the seat it asks", () => {
    const run = ev("case.provisional", "c2", "Lars Sander", LEAD, { approvals: [{ kind: "person", userId: J }] });
    expect(last(ev("case.approval", "c2", H, J, { runId: run.id, approvalAnswer: "yes" }), [run], [J])).toEqual(byName);
    expect(out([run, ev("case.commented", "c2", H, J, { text: "x" })]).events[0].payload.approvals).toEqual([{ kind: "person", userId: J }]);
  });

  it("goes out by name: the sponsor's answer to an ask for help, and only that one", () => {
    const say = () => ev("project.commented", "p1", H, J, { text: "x" });
    const ask = [...opened, ev("project.invited", "p1", "Lars Sander", LEAD, { userId: J, role: "sponsor" }), ev("project.help.asked", "p1", "Lars Sander", LEAD, { stepId: "s", text: "?" })];
    expect(last(say(), ask)).toEqual(byName);
    expect(last(say(), [...ask, say()])).toEqual(hidden);
  });

  it("stays under the handle when anyone could have written it", () => {
    for (const type of ["project.commented", "project.step.moved", "project.page.edited", "project.claimed"] as const) expect(last(ev(type, "p1", H, J, { text: "x" }))).toEqual(hidden);
    expect(last(ev("project.renamed", "p1", H, J, { title: "x" }), [raised("c1"), yes("c1", "p1")])).toEqual(hidden); // not named on this project
  });

  it("falls back to the made id when the name is unknown", () => {
    const [e] = out([ev("project.invite.answered", "p1", H, "u_gone", { userId: "u_gone", name: "Gone", take: true })]).events;
    expect([e.actor, e.actorUserId]).toEqual([H, idFor("p1", "u_gone")]);
  });

  // A new project event must be put on one side: does the page or a right say who did it (NAMED_PROJECT_ACTS), or may anybody on the team do it?
  it("is decided for every project event there is", () => {
    const anybody = [
      "project.step.added", "project.step.moved", "project.step.edited", "project.step.checklist", "project.step.commented", "project.commented", "project.rewarded", "project.claimed",
      "project.lead.vacated", "project.page.added", "project.page.edited", "project.page.moved", "project.page.removed", "project.page.restored", "project.tool.added", "project.tool.moved",
      "project.tool.edited", "project.tool.removed", "project.tool.restored", "project.page.merged", "project.page.unmerged", "project.milestone.added", "project.milestone.edited",
      "project.form.saved", "project.request.stepped", "project.request.declined", "project.request.reopened", "agent.suggested", "agent.planned", "agent.ran",
    ];
    expect([...anybody, ...NAMED_PROJECT_ACTS].sort()).toEqual([...new Set([...PROJECT_EVENT_TYPES, ...AGENT_EVENT_TYPES])].sort());
  });
});

it("the seed's own rows hide the same ids: the raiser, a project's authors, the persona's handle", () => {
  const seed = {
    ...NONE, cases: [{ id: "c1", from: H, fromUserId: J, seedEvents: [{ type: "case.commented", day: 0, actor: H, actorUserId: J, payload: {} }] }] as unknown as SeedCase[],
    projects: [{ id: "p1", sources: ["c1"], lead: "Lars Sander", leadUserId: LEAD, members: [NAMES[J]], memberUserIds: [J], authorUserIds: [J] }] as unknown as SeedProject[],
    personas: [{ who: { name: NAMES[J], userId: J, handle: H } }] as unknown as VeilSeed["personas"],
  };
  const got = out([], { seed }).seed, id = idFor("c1", J);
  expect(got.cases[0]).toMatchObject({ fromUserId: id, seedEvents: [{ actorUserId: id }] });
  expect(got.projects![0]).toMatchObject({ leadUserId: LEAD, memberUserIds: [J], authorUserIds: [id] });
  expect(got.personas[0].who).toMatchObject({ userId: J, handle: null });
  expect(out([], { seed, viewerId: J }).seed).toEqual(seed);
});

describe("what the screens make of it", () => {
  it("one person under one handle counts once, though two ideas show two ids", () => {
    const events = [raised("c1"), raised("c2", K, "Anonymous #5512"), ev("case.affected", "c2", H, J), ev("case.merged", "c1", "Lars Sander", LEAD, { into: "c2" })];
    expect(affectedOn({ events: out(events).events, day: 1 }, "c2").map((a) => a.name)).toEqual(affectedOn({ events, day: 1 }, "c2").map((a) => a.name));
  });

  it("an act of the desk stays the desk's when a person under a handle holds it", () => {
    const seats = [{ id: "s1", roleId: "r1", userId: J, label: "Quality", sort: 0 }] as unknown as Parameters<typeof latestActivity>[2];
    const events = [ev("case.raised", "c1", "Kim Weber", K, { title: "t", assigneeRoleHolderId: "s1" }), ev("case.read", "c1", H, J)];
    expect(latestActivity("c1", { events: out(events).events, day: 1 }, seats)).toEqual(latestActivity("c1", { events, day: 1 }, seats));
  });
});
