// The static demo's steps and the one its button takes next (components/shell/demoSteps.ts).
import { expect, it } from "vitest";
import { demoSteps, nextStep, type Story, type StoryMoves } from "@/components/shell/demoSteps";
import type { RaiseHooks } from "@/lib/demo-controls";

const noop = () => {};
const MOVES: StoryMoves = { raise: noop, history: noop, inbox: noop, openCase: noop, accept: noop, openProject: noop, manager: noop };
const HOOKS: RaiseHooks = { at: -1, fillIdea: null, fillAnswer: null, send: null, preview: null, findReceiver: null };
const START: Story = {
  published: null, project: null, decided: false, projectsOn: true, leading: false, managing: false, caseOpen: false, onProject: false, reached: 0,
};
const SENT: Partial<Story> = { published: { title: "Screens", assignee: "T. Vogel", hasDesk: true }, reached: 4 };
const next = (story: Partial<Story>, done = -1, hooks: Partial<RaiseHooks> = {}) => {
  const at = { ...START, ...story };
  const steps = demoSteps({ ...HOOKS, ...hooks }, at, MOVES);
  const step = steps[nextStep(steps, done, at)];
  return step ? `${step.label}${step.can ? "" : " (waits)"}` : "done";
};

it("starts with the sample idea and waits until the page offers it", () => {
  expect(next({})).toBe("Fill sample idea (waits)");
  expect(next({}, -1, { fillIdea: noop })).toBe("Fill sample idea");
});

it("passes over what the presenter did on the page itself", () => {
  expect(next({ reached: 1 }, -1, { at: 1, fillAnswer: noop })).toBe("First answer");
  expect(next({ reached: 1 }, -1, { at: 1, send: noop })).toBe("Send answer");
  expect(next(SENT)).toBe("Switch to team leader");
  expect(next({ ...SENT, leading: true })).toBe("Open the idea");
  expect(next({ ...SENT, leading: true, caseOpen: true })).toBe("Accept it");
  expect(next({ ...SENT, leading: true, decided: true, project: { title: "Screens" } })).toBe("Open the project");
  expect(next({ ...SENT, leading: true, decided: true, projectsOn: false })).toBe("Manager view");
  expect(next({ ...SENT, decided: true, managing: true })).toBe("done");
});

it("offers the switch again when the presenter left the leader's inbox before the yes", () => {
  const steps = demoSteps(HOOKS, START, MOVES).map((s) => s.label);
  expect(next(SENT, steps.indexOf("Switch to team leader"))).toBe("Switch to team leader");
});
