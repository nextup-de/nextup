// The static demo's steps and the one its button takes next (components/demo/demoSteps.ts).
import { expect, it } from "vitest";
import { demoSteps, nextStep, stepToLeave, type Story, type StoryMoves } from "@/components/demo/demoSteps";
import type { RaiseHooks } from "@/components/demo/storyState";

const noop = () => {};
const MOVES: StoryMoves = { raise: noop, inbox: noop, openCase: noop, accept: noop, openProject: noop, backToProject: noop, manager: noop };
const HOOKS: RaiseHooks = { at: -1, fillIdea: null, fillAnswer: null, send: null, preview: null, closePreview: null, findReceiver: null };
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

const labels = () => demoSteps(HOOKS, START, MOVES).map((s) => s.label);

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

it("offers the switch after the yes too: the project is never opened as the employee", () => {
  const decided: Partial<Story> = { ...SENT, decided: true, project: { title: "Screens" } };
  expect(next(decided, labels().indexOf("Find receiver"))).toBe("Switch to team leader"); // a step back to the employee
  expect(next(decided, labels().indexOf("Accept it"))).toBe("Switch to team leader"); // the role switched by hand
  expect(next({ ...decided, leading: true }, labels().indexOf("Switch to team leader"))).toBe("Open the project");
});

it("goes back from the manager's view to the leader's project, or to the inbox where there is none", () => {
  const undone: string[] = [];
  const moves: StoryMoves = { ...MOVES, inbox: () => undone.push("inbox"), backToProject: () => undone.push("project") };
  const story: Story = { ...START, ...SENT, decided: true, managing: true };
  for (const project of [{ title: "Screens" }, null]) demoSteps(HOOKS, { ...story, project }, moves).at(-1)?.undo?.();
  expect(undone).toEqual(["project", "inbox"]);
});

it("opens the last look again when it was closed by hand", () => {
  expect(next({ reached: 3 }, labels().indexOf("Preview"), { at: 3, preview: noop })).toBe("Preview");
  expect(next({ reached: 3 }, labels().indexOf("Preview"), { at: 3, findReceiver: noop })).toBe("Find receiver");
});

it("goes back over what cannot be undone, to a step that shows something", () => {
  const leave = (story: Partial<Story>, from: string, hooks: Partial<RaiseHooks> = {}) => {
    const steps = demoSteps({ ...HOOKS, ...hooks }, { ...START, ...story }, MOVES);
    return steps[stepToLeave(steps, labels().indexOf(from))]?.label ?? "nothing";
  };
  const decided: Partial<Story> = { ...SENT, leading: true, decided: true, project: { title: "Screens" } };
  expect(leave({}, "Fill sample idea", { send: noop })).toBe("Fill sample idea");
  expect(leave({ reached: 1 }, "Send to NextUp")).toBe("nothing");
  expect(leave({ reached: 3 }, "Preview", { at: 3, closePreview: noop })).toBe("Preview");
  expect(leave(SENT, "Find receiver")).toBe("nothing");
  expect(leave({ ...SENT, leading: true, caseOpen: true }, "Open the idea")).toBe("Open the idea");
  expect(leave({ ...decided, managing: true }, "Manager view")).toBe("Manager view");
  expect(leave(decided, "Accept it")).toBe("Switch to team leader");
});
