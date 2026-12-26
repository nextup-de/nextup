"use client";
// Where the static demo's story stands and how it moves on (DemoControls.tsx): the step the button takes next, taking it, a step back and
// the restart.
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { getOpenCase, noOpenCase, subscribeOpenCase } from "@/components/inbox/openCase";
import { useAct, useDemoTools, useShell, useViewer, useWorkspace } from "@/components/workspace/contexts";
import { DEMO_IDEA } from "@/features/demo/idea-script";
import { projectOfCase } from "@/features/projects/selectors";
import {
  getRaiseHooks, getRun, getServerRun, noRaiseHooks, RUN_PARAM, setRun, subscribeRaiseHooks, subscribeRun,
} from "./storyState";
import { demoSteps, nextStep, stepToLeave, type Story, type StoryMoves } from "./demoSteps";

export function useDemoStory() {
  const { S, href, flag, seed } = useWorkspace();
  const { role } = useViewer();
  const act = useAct();
  const { showToast } = useShell();
  const { setRole, setLeadAs } = useDemoTools();
  const router = useRouter();
  const pathname = usePathname();
  const hooks = useSyncExternalStore(subscribeRaiseHooks, getRaiseHooks, noRaiseHooks);
  const run = useSyncExternalStore(subscribeRun, getRun, getServerRun); // this page load's run
  const inboxCase = useSyncExternalStore(subscribeOpenCase, getOpenCase, noOpenCase); // the case open in the leader's inbox
  // Remember how far the script got: while NextUp answers the page offers nothing, and `at` reads -1.
  useEffect(() => { if (hooks.at > run.reached) setRun({ reached: hooks.at }); }, [hooks.at, run.reached]);

  // The case the script published: the newest one raised in this browser with the idea's title.
  const added = S.cases.filter((c) => !c.seed);
  const published = added.find((c) => c.title === DEMO_IDEA.text) ?? added.at(-1) ?? null;
  const decided = !!published?.decided;
  // The project that yes opened, on the team leader's screen; the manager's view comes only after it.
  const project = published?.decided?.answer === "yes" ? projectOfCase(S, published) ?? null : null;
  const projectHref = project ? href("/projects/" + encodeURIComponent(project.id)) : null;
  const onCase = !!published && (inboxCase === published.id || pathname === href("/cases/" + encodeURIComponent(published.id)));
  const leading = role === "leader";
  // The same clicks made on the page itself pass the steps over, so the button always offers what is still to do.
  const story: Story = {
    published: published && { title: published.title, assignee: published.assignee, hasDesk: !!published.assigneeSeatId }, project, decided,
    projectsOn: flag("projects"), leading, managing: role === "manager" && decided, // the end of the story: the manager's screens once the yes is in
    caseOpen: leading && onCase, onProject: !!projectHref && pathname === projectHref, reached: Math.max(run.reached, hooks.at),
  };

  // "Yes, do it": with projects on, the yes opens a draft the receiver sets up, as the yes sheet does.
  const accept = () => {
    if (!published) return;
    const seat = seed.seats.find((s) => s.id === published.assigneeSeatId);
    if (story.projectsOn) act.accept(published.id, { lead: { userId: seat?.userId ?? null, name: published.assignee } });
    else act.decide(published.id, "yes");
    showToast("Yes. " + published.from + " has been told" + (story.projectsOn ? "; the draft is open." : "."));
  };
  const moves: StoryMoves = {
    accept,
    raise: () => setRole("member"), // back on Jonas's raise page, the conversation as it was
    inbox: () => { if (published?.assigneeSeatId) setLeadAs(published.assigneeSeatId); },
    openCase: () => { if (published) router.push(href("/inbox?id=" + encodeURIComponent(published.id))); },
    openProject: () => { if (projectHref) router.push(projectHref); },
    backToProject: () => { setRun({ toProject: true }); moves.inbox(); }, // the leader again, on the project they had open
    manager: () => setRole("manager"),
  };

  // Switching to the leader always lands in their inbox (a role that may not see the manager's page is sent home), so the
  // way back to the project goes on from there.
  const inInbox = leading && pathname === href("/inbox");
  useEffect(() => {
    if (!run.toProject || !inInbox || !projectHref) return;
    setRun({ toProject: false });
    router.replace(projectHref);
  }, [run.toProject, inInbox, projectHref, router]);

  const steps = demoSteps(hooks, story, moves);
  const at = nextStep(steps, run.done, story);
  const step = steps[at] ?? null;
  const leave = stepToLeave(steps, run.done);
  return {
    step,
    take: () => { if (!step?.can) return; setRun({ done: at, toProject: false }); step.run(); },
    // A step back: the screen from before the last step comes back, and the button offers the step again. What a step
    // changed in the data (a message sent, the yes) stays done: such a step is passed over.
    canGoBack: leave >= 0,
    goBack: () => { if (leave < 0) return; setRun({ done: leave - 1 }); steps[leave].undo?.(); },
    // Start from the seed: the raise page loads again (components/demo/StaticDemo.tsx wipes what the last run
    // added), and the run there begins at Fill sample idea (components/demo/storyState.ts RUN_PARAM).
    restart: () => window.location.assign(href("/raise") + "?" + RUN_PARAM),
  };
}
