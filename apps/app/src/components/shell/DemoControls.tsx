"use client";
// The demo controls: the presenter's remote for the static demo's story (features/ideas/demo-script.ts), in
// the dev menu's language and size (dark panel, IBM Plex Mono caps, the toggles' solid orange). It sits in
// the dev column right under the Dev button. Its grip drags the card anywhere; the Dev button and its panel
// stay in their corner and only step aside when the card would cover them - the one part of the page it
// moves. A reload or the reset button puts it back. The chevron folds it to a pill like the Dev button's
// (remembered in this browser). Clicks on it never reach the page behind: no menu of the app closes, nothing
// moves out of its way. The next step's title with where it happens, and one button that takes it; the
// three dots go a step back or restart the demo. Every click the story needs is a step here:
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
// The button waits (dimmed, its tooltip says why) while the step cannot be taken yet - until NextUp has
// answered, until the idea is sent. The raise page says which clicks it can take (lib/demo-controls.ts).
// A step the presenter took on the page itself (the role switched in the dev panel, the idea opened in the
// inbox, its own "Yes, do it", the project opened from a link) is passed over, so the button never gets stuck.
// Static demo only.
// The card's place, fold and menu live in useDemoCard.ts.
import { useEffect, useSyncExternalStore } from "react";
import { useAct, useDemoTools, useShell, useViewer, useWorkspace } from "@/components/workspace/contexts";
import { usePathname, useRouter } from "next/navigation";
import { DEMO_IDEA, FILLED_ANSWERS } from "@/features/ideas/demo-script";
import { projectOfCase } from "@/features/projects/selectors";
import { getInboxCase, getRaiseHooks, getRun, getServerRun, noInboxCase, noRaiseHooks, RUN_PARAM, setRun, subscribeInboxCase, subscribeRaiseHooks, subscribeRun } from "@/lib/demo-controls";
import { useDemoCard } from "./useDemoCard";
import styles from "./DemoControls.module.css";
import dev from "./DevPanel.module.css";

// `where`: the tag on the right - where the step happens. `verb`: the button. `undo`: how "Back a step" leaves
// this step - the screen before it (browser history, or the role switched back); none where only data changed.
// `past`: already done on the page itself (the composer's own send, the chat's Publish): the button passes it over.
type Step = { label: string; where: string; verb: string; sub: string; can: boolean; run: () => void; undo?: () => void; past?: boolean };
const ORDINAL = ["First", "Second", "Third", "Fourth"];

export function DemoControls() {
  const { S, href, flag, seed } = useWorkspace();
  const { role } = useViewer();
  const act = useAct();
  const { showToast } = useShell();
  const { setRole, setLeadAs } = useDemoTools();
  const router = useRouter();
  const hooks = useSyncExternalStore(subscribeRaiseHooks, getRaiseHooks, noRaiseHooks);
  const run = useSyncExternalStore(subscribeRun, getRun, getServerRun); // this page load's run
  const inboxCase = useSyncExternalStore(subscribeInboxCase, getInboxCase, noInboxCase); // the case open in the leader's inbox
  const pathname = usePathname();
  // Remember how far the script got: while NextUp answers the page offers nothing, and `at` reads -1.
  useEffect(() => { if (hooks.at > run.reached) setRun({ reached: hooks.at }); }, [hooks.at, run.reached]);
  const { card, isFolded, setFolded, menu, setMenu, moved, onGripDown, onGripMove, onGripUp, resetSpot, keep, toggleMenu } = useDemoCard();

  // The case the script published: the newest one raised in this browser with the idea's title.
  const added = S.cases.filter((c) => !c.seed);
  const published = added.find((c) => c.title === DEMO_IDEA.text) ?? added.at(-1) ?? null;

  // Start from the seed: the raise page loads again (components/demo/StaticDemo.tsx wipes what the last run
  // added), and the run there begins at Fill sample idea (lib/demo-controls.ts RUN_PARAM).
  const start = () => window.location.assign(href("/raise") + "?" + RUN_PARAM);

  const raise = () => setRole("member"); // back on Jonas's raise page, the conversation as it was
  const history = () => router.back(); // the screen before, from the browser's history (the raise page's URL names its screens)
  const inbox = () => { if (published?.assigneeSeatId) setLeadAs(published.assigneeSeatId); };
  const openCase = () => { if (published) router.push(href("/inbox?id=" + encodeURIComponent(published.id))); };
  // "Yes, do it": with projects on, the yes opens a draft the receiver sets up, as the yes sheet does.
  const accept = () => {
    if (!published) return;
    if (flag("projects")) act.accept(published.id, { lead: { userId: seed.seats.find((s) => s.id === published.assigneeSeatId)?.userId ?? null, name: published.assignee } });
    else act.decide(published.id, "yes");
    showToast("Yes. " + published.from + " has been told" + (flag("projects") ? "; the draft is open." : "."));
  };
  // The project that yes opened, on the team leader's screen; the manager's view comes only after it.
  const project = published?.decided?.answer === "yes" ? projectOfCase(S, published) : undefined;
  const projectHref = project ? href("/projects/" + encodeURIComponent(project.id)) : null;
  const openProject = () => { if (projectHref) router.push(projectHref); };
  const leading = role === "leader";
  // The same clicks made on the page itself pass the steps over, so the button always offers what is still to do.
  const decided = !!published?.decided;
  const managing = role === "manager" && decided; // the manager's screens once the yes is in: the end of the story
  const caseOpen = !!published && leading && (inboxCase === published.id || pathname === href("/cases/" + encodeURIComponent(published.id)));
  const onProject = !!projectHref && pathname === projectHref;
  const reached = Math.max(run.reached, hooks.at); // how far the conversation got in the script this run
  const steps: Step[] = [
    { label: "Fill sample idea", where: "Raise", verb: "Fill", sub: hooks.fillIdea ? "The reporting-screen idea" : "On the raise page, before anything is sent", can: !!hooks.fillIdea, run: () => hooks.fillIdea?.(), past: reached >= 1 },
    { label: "Send to NextUp", where: "Raise", verb: "Send", sub: hooks.send ? "Ask NextUp" : "Fill the idea first", can: !!hooks.send, run: () => hooks.send?.(), past: reached >= 1 },
    ...Array.from({ length: FILLED_ANSWERS }, (_, k): Step[] => [
      { label: ORDINAL[k] + " answer", where: "Chat", verb: "Fill", sub: hooks.at === k + 1 && hooks.fillAnswer ? "The script’s answer to NextUp’s question" : "Waiting for NextUp’s question", can: hooks.at === k + 1 && !!hooks.fillAnswer, run: () => hooks.fillAnswer?.(),
        past: reached >= k + 2 || (hooks.at === k + 1 && !!hooks.send && !hooks.fillAnswer) },
      { label: "Send answer", where: "Chat", verb: "Send", sub: hooks.at === k + 1 && hooks.send ? "Send it to NextUp" : "Fill the answer first", can: hooks.at === k + 1 && !!hooks.send, run: () => hooks.send?.(), past: reached >= k + 2 },
    ]).flat(),
    { label: "Preview", where: "Chat", verb: "Preview", sub: hooks.preview ? "The last look before it goes out" : "Waiting for NextUp’s reply", can: !!hooks.preview, run: () => hooks.preview?.(), undo: history, past: !!hooks.findReceiver || !!published },
    { label: "Find receiver", where: "Preview", verb: "Send", sub: hooks.findReceiver ? "To the receiver NextUp suggests" : "Open the preview first", can: !!hooks.findReceiver, run: () => hooks.findReceiver?.(), undo: history, past: !!published },
    { label: "Switch to team leader", where: "Inbox", verb: "Switch", sub: published ? "The inbox of " + published.assignee : "Waiting for the idea to be sent", can: !!published?.assigneeSeatId, run: inbox, undo: raise,
      past: !!published && (leading || decided) },
    { label: "Open the idea", where: "Inbox", verb: "Open", sub: published ? published.title : "Send the idea first", can: !!published && leading, run: openCase, undo: inbox, // not history: the person is not in the URL
      past: caseOpen || decided },
    { label: "Accept it", where: "Inbox", verb: "Accept", sub: "Yes, do it", can: !!published && leading && !decided, run: accept,
      past: decided },
    { label: "Open the project", where: "Projects", verb: "Open", sub: project ? project.title : "Accept the idea first", can: !!project, run: openProject, undo: openCase,
      past: !flag("projects") || onProject || managing || (decided && !project) },
    { label: "Manager view", where: "Dashboard", verb: "Open", sub: "The Dashboard", can: true, run: () => setRole("manager"), undo: inbox,
      past: managing },
  ];
  // The step the button takes; steps.length once all are taken.
  let at = run.done + 1;
  while (steps[at]?.past) at += 1;
  // Opening and accepting the idea need the leader's inbox: away from it before the yes (the role switched by
  // hand), the button offers the switch again instead of waiting.
  const toLead = steps.findIndex((s) => s.label === "Switch to team leader");
  if (published && !leading && !decided && at > toLead && steps[at]?.where === "Inbox") at = toLead;
  const step = steps[at] ?? null;
  const take = () => { if (!step?.can) return; setRun({ done: at }); step.run(); };
  // A step back: the button offers the last step again, and the screen from before it comes back. A step that
  // changed data (a message sent, the yes) stays done - nothing is undone, the step is only offered again.
  const goBack = () => { setMenu(null); const undo = steps[run.done]?.undo; setRun({ done: Math.max(-1, run.done - 1) }); undo?.(); };
  const restart = () => { setMenu(null); start(); };

  // Folded: a pill like the Dev button's; a click unfolds it where it is.
  if (isFolded) return (
    <div className={styles.card} ref={card} role="group" aria-label="Demo controls" data-folded="true" onMouseDown={keep} onClick={keep} onTouchStart={keep}>
      <button type="button" className={dev.toggle} onClick={() => setFolded(false)} aria-label="Expand demo controls" title={step ? "Next: " + step.label : "Demo done"}>
        <span className={dev.toggleDot} />Demo
      </button>
    </div>
  );

  return (
    <div className={styles.card} ref={card} role="group" aria-label="Demo controls" onMouseDown={keep} onClick={keep} onTouchStart={keep}>
      <div className={styles.head}>
        <span className={styles.grip} onPointerDown={onGripDown} onPointerMove={onGripMove} onPointerUp={onGripUp} onPointerCancel={onGripUp}
          title="Drag to move" aria-hidden="true">
          <svg width="6" height="12" viewBox="0 0 6 12" fill="currentColor"><circle cx="1.2" cy="1.5" r="1.2" /><circle cx="4.8" cy="1.5" r="1.2" /><circle cx="1.2" cy="6" r="1.2" /><circle cx="4.8" cy="6" r="1.2" /><circle cx="1.2" cy="10.5" r="1.2" /><circle cx="4.8" cy="10.5" r="1.2" /></svg>
        </span>
        <span className={styles.title} aria-live="polite">{step ? step.label : "Demo done"}</span>
        <span className={styles.where}>{step ? step.where : "Demo"}</span>
        {moved && (
          <button type="button" className={styles.icon} onClick={resetSpot} aria-label="Reset position" title="Back under the Dev button">
            <svg width="11" height="11" viewBox="0 0 11 11" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M1.5 1.5l7 7M9.5 3.5v6h-6" /></svg>
          </button>
        )}
        <button type="button" className={styles.icon} onClick={() => { setMenu(null); setFolded(true); }} aria-label="Collapse demo controls" title="Collapse">
          <svg width="10" height="6" viewBox="0 0 10 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M1 1l4 4 4-4" /></svg>
        </button>
        <button type="button" className={styles.icon} onClick={toggleMenu} aria-label="Demo menu" aria-haspopup="menu" aria-expanded={!!menu}>
          <svg width="4" height="14" viewBox="0 0 4 14" fill="currentColor" aria-hidden="true"><circle cx="2" cy="2" r="1.4" /><circle cx="2" cy="7" r="1.4" /><circle cx="2" cy="12" r="1.4" /></svg>
        </button>
      </div>
      <div className={styles.rule} />
      <button type="button" className={styles.go} onClick={step ? take : restart} disabled={!!step && !step.can}
        title={step ? step.sub : "Start the demo over"} aria-label={step ? step.label : "Restart demo"}>
        <span>{step ? step.verb : "Restart"}</span>
        <svg width="16" height="12" viewBox="0 0 16 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M1 6h13M9 1l5 5-5 5" /></svg>
      </button>
      {menu && (
        <div className={styles.menu} data-side={menu} role="menu">
          <button type="button" role="menuitem" onClick={goBack} disabled={run.done < 0}>Back a step</button>
          <button type="button" role="menuitem" onClick={restart}>Restart demo</button>
        </div>
      )}
    </div>
  );
}
