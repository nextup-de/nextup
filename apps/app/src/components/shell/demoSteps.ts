// The steps of the demo controls (DemoControls.tsx), in the order the story takes them (features/ideas/demo-script.ts):
//
//   Fill sample idea  the reporting-screen idea in the start view
//   Send to NextUp    Ask NextUp: the chat with NextUp's reply, its short read and what is still unclear
//   First, Second answer + Send answer  each filled and sent: three exchanges before it can be published
//   Preview           the last look before it goes out
//   Find receiver     to the receiver NextUp ranks first
//   Switch to team leader  the inbox of whoever received it
//   Open the idea     the idea open in that inbox
//   Accept it         "Yes, do it" (a project opens when projects are on)
//   Open the project  the team leader's new project (skipped when projects are off)
//   Manager view      the Dashboard
//
// The raise page says which clicks it can take (lib/demo-controls.ts). A step the presenter took on the page itself (the role switched in
// the dev panel, the idea opened in the inbox, its own "Yes, do it", the project opened from a link) is passed over, so the button never
// gets stuck.
import { FILLED_ANSWERS } from "@/features/ideas/demo-script";
import type { RaiseHooks } from "@/lib/demo-controls";

// `where`: the tag on the right - where the step happens. `verb`: the button. `undo`: how "Back a step" leaves
// this step - the screen before it (the last look closed, or the role switched back); none where only data changed.
// `past`: already done on the page itself (the composer's own send, the chat's Publish): the button passes it over.
export type DemoStep = {
  label: string; where: string; verb: string; sub: string; can: boolean; run: () => void; undo?: () => void; past?: boolean;
};

/** Where the story stands on the pages. */
export type Story = {
  /** The case the script published, and what its yes opened. */
  published: { title: string; assignee: string; hasDesk: boolean } | null; project: { title: string } | null;
  decided: boolean; projectsOn: boolean;
  /** The role shown is the team leader's; the manager's, once the yes is in. */
  leading: boolean; managing: boolean;
  caseOpen: boolean; onProject: boolean;
  /** How far the conversation got in the script this run. */
  reached: number;
};

/** The clicks that are not the raise page's own. */
export type StoryMoves = Record<"raise" | "inbox" | "openCase" | "accept" | "openProject" | "backToProject" | "manager", () => void>;

const ORDINAL = ["First", "Second", "Third", "Fourth"];
const TO_LEADER = "Switch to team leader";
const PREVIEW = "Preview";

/** One of the script's answers: filled into the composer, then sent. `k`: its place, from 0. */
function answerSteps(k: number, hooks: RaiseHooks, reached: number): DemoStep[] {
  const asked = hooks.at === k + 1;
  const canFill = asked && !!hooks.fillAnswer, canSend = asked && !!hooks.send;
  return [
    {
      label: ORDINAL[k] + " answer", where: "Chat", verb: "Fill", can: canFill, run: () => hooks.fillAnswer?.(),
      sub: canFill ? "The script’s answer to NextUp’s question" : "Waiting for NextUp’s question",
      past: reached >= k + 2 || (canSend && !hooks.fillAnswer),
    },
    {
      label: "Send answer", where: "Chat", verb: "Send", can: canSend, run: () => hooks.send?.(),
      sub: canSend ? "Send it to NextUp" : "Fill the answer first", past: reached >= k + 2,
    },
  ];
}

/** On the raise page: the idea filled and sent, the answers, the last look, out to its receiver. */
function raiseSteps(hooks: RaiseHooks, { reached, published }: Story): DemoStep[] {
  return [
    {
      label: "Fill sample idea", where: "Raise", verb: "Fill", can: !!hooks.fillIdea, run: () => hooks.fillIdea?.(),
      sub: hooks.fillIdea ? "The reporting-screen idea" : "On the raise page, before anything is sent", past: reached >= 1,
    },
    {
      label: "Send to NextUp", where: "Raise", verb: "Send", can: !!hooks.send, run: () => hooks.send?.(),
      sub: hooks.send ? "Ask NextUp" : "Fill the idea first", past: reached >= 1,
    },
    ...Array.from({ length: FILLED_ANSWERS }, (_, k) => answerSteps(k, hooks, reached)).flat(),
    {
      label: PREVIEW, where: "Chat", verb: "Preview", can: !!hooks.preview, run: () => hooks.preview?.(), undo: hooks.closePreview ?? undefined,
      sub: hooks.preview ? "The last look before it goes out" : "Waiting for NextUp’s reply", past: !!hooks.findReceiver || !!published,
    },
    {
      label: "Find receiver", where: "Preview", verb: "Send", can: !!hooks.findReceiver, run: () => hooks.findReceiver?.(),
      sub: hooks.findReceiver ? "To the receiver NextUp suggests" : "Open the preview first", past: !!published,
    },
  ];
}

/** On the receiver's side: their inbox, the yes, the project it opened, the manager's Dashboard. */
function receiverSteps(story: Story, moves: StoryMoves): DemoStep[] {
  const { published, project, decided, leading, managing } = story;
  const arrived = !!published && leading;
  return [
    {
      label: TO_LEADER, where: "Inbox", verb: "Switch", can: !!published?.hasDesk, run: moves.inbox, undo: moves.raise,
      sub: published ? "The inbox of " + published.assignee : "Waiting for the idea to be sent", past: !!published && (leading || managing),
    },
    {
      label: "Open the idea", where: "Inbox", verb: "Open", can: arrived, run: moves.openCase,
      undo: decided ? undefined : moves.inbox, // decided, it is no longer in the inbox: there is nothing to close
      sub: published ? published.title : "Send the idea first", past: story.caseOpen || decided,
    },
    { label: "Accept it", where: "Inbox", verb: "Accept", sub: "Yes, do it", can: arrived && !decided, run: moves.accept, past: decided },
    {
      label: "Open the project", where: "Projects", verb: "Open", can: !!project, run: moves.openProject, undo: moves.openCase,
      sub: project ? project.title : "Accept the idea first",
      past: !story.projectsOn || story.onProject || managing || (decided && !project),
    },
    {
      label: "Manager view", where: "Dashboard", verb: "Open", sub: "The Dashboard", can: true, run: moves.manager,
      undo: project ? moves.backToProject : moves.inbox, // the leader's screen before it
      past: managing,
    },
  ];
}

export const demoSteps = (hooks: RaiseHooks, story: Story, moves: StoryMoves): DemoStep[] =>
  [...raiseSteps(hooks, story), ...receiverSteps(story, moves)];

/** The step the button takes: the first after the last one taken that is not done yet; steps.length once all are taken. */
export function nextStep(steps: readonly DemoStep[], done: number, { published, leading }: Story): number {
  let at = done + 1;
  while (steps[at]?.past) at += 1;
  // The last look closed by hand, or its desk window: the button opens it again instead of waiting for good.
  const toPreview = steps.findIndex((s) => s.label === PREVIEW);
  if (!published && at > toPreview && steps[toPreview].can) return toPreview;
  // The idea and the project it becomes are the leader's to open: on another screen (a step back to the employee, the
  // role switched by hand), the button offers the switch again instead of opening them as somebody else.
  const toLeader = steps.findIndex((s) => s.label === TO_LEADER);
  const leadersStep = steps[at]?.where === "Inbox" || steps[at]?.where === "Projects";
  return published && !leading && at > toLeader && leadersStep ? toLeader : at;
}

/**
 * The step "Back a step" leaves: the last one taken that has a screen to go back from, or that the button can offer again. A step that only
 * changed data and stays done (a message sent, the yes) is passed over, so every press shows something. -1: nothing to go back to.
 */
export function stepToLeave(steps: readonly DemoStep[], done: number): number {
  let at = Math.min(done, steps.length - 1);
  while (at >= 0 && steps[at].past && !steps[at].undo) at -= 1;
  return at;
}
