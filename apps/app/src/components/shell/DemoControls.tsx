"use client";
// The demo controls: the presenter's remote for the static demo's story (features/ideas/demo-script.ts), in
// the dev menu's language and size (dark panel, IBM Plex Mono caps, the toggles' solid orange). It sits in
// the dev column right under the Dev button. Its grip drags the card anywhere; the Dev button and its panel
// stay in their corner and only step aside when the card would cover them - the one part of the page it
// moves. A reload or the reset button puts it back. The chevron folds it to a pill like the Dev button's
// (remembered in this browser). Clicks on it never reach the page behind: no menu of the app closes, nothing
// moves out of its way. The next step's title with where it happens, and one button that takes it; the
// three dots go a step back or restart the demo. Every click the story needs is a step (demoSteps.ts).
//
// The button waits (dimmed, its tooltip says why) while the step cannot be taken yet - until NextUp has
// answered, until the idea is sent. Static demo only.
// The card's place, fold and menu live in useDemoCard.ts, where the story stands in useDemoStory.ts.
import styles from "./DemoControls.module.css";
import dev from "./DevPanel.module.css";
import { useDemoCard } from "./useDemoCard";
import { useDemoStory } from "./useDemoStory";

const stroke = { fill: "none", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round" } as const;

const GripDots = () => (
  <svg width="6" height="12" viewBox="0 0 6 12" fill="currentColor">
    {[1.5, 6, 10.5].flatMap((cy) => [1.2, 4.8].map((cx) => <circle key={`${cx} ${cy}`} cx={cx} cy={cy} r="1.2" />))}
  </svg>
);
const ResetArrow = () => (
  <svg width="11" height="11" viewBox="0 0 11 11" {...stroke} strokeWidth="1.7" aria-hidden="true"><path d="M1.5 1.5l7 7M9.5 3.5v6h-6" /></svg>
);
const Chevron = () => (
  <svg width="10" height="6" viewBox="0 0 10 6" {...stroke} strokeWidth="1.8" aria-hidden="true"><path d="M1 1l4 4 4-4" /></svg>
);
const MenuDots = () => (
  <svg width="4" height="14" viewBox="0 0 4 14" fill="currentColor" aria-hidden="true">
    <circle cx="2" cy="2" r="1.4" /><circle cx="2" cy="7" r="1.4" /><circle cx="2" cy="12" r="1.4" />
  </svg>
);
const GoArrow = () => (
  <svg width="16" height="12" viewBox="0 0 16 12" {...stroke} strokeWidth="2" aria-hidden="true"><path d="M1 6h13M9 1l5 5-5 5" /></svg>
);

export function DemoControls() {
  const { step, take, canGoBack, goBack, restart } = useDemoStory();
  const { card, isFolded, setFolded, menu, setMenu, moved, onGripDown, onGripMove, onGripUp, resetSpot, keep, toggleMenu } = useDemoCard();
  const fromMenu = (act: () => void) => () => { setMenu(null); act(); };

  // Folded: a pill like the Dev button's; a click unfolds it where it is.
  if (isFolded) return (
    <div className={styles.card} ref={card} role="group" aria-label="Demo controls" data-folded="true" onMouseDown={keep} onClick={keep} onTouchStart={keep}>
      <button type="button" className={dev.toggle} onClick={() => setFolded(false)} aria-label="Expand demo controls"
        title={step ? "Next: " + step.label : "Demo done"}>
        <span className={dev.toggleDot} />Demo
      </button>
    </div>
  );

  return (
    <div className={styles.card} ref={card} role="group" aria-label="Demo controls" onMouseDown={keep} onClick={keep} onTouchStart={keep}>
      <div className={styles.head}>
        <span className={styles.grip} onPointerDown={onGripDown} onPointerMove={onGripMove} onPointerUp={onGripUp} onPointerCancel={onGripUp}
          title="Drag to move" aria-hidden="true">
          <GripDots />
        </span>
        <span className={styles.title} aria-live="polite">{step ? step.label : "Demo done"}</span>
        <span className={styles.where}>{step ? step.where : "Demo"}</span>
        {moved && (
          <button type="button" className={styles.icon} onClick={resetSpot} aria-label="Reset position" title="Back under the Dev button">
            <ResetArrow />
          </button>
        )}
        <button type="button" className={styles.icon} onClick={fromMenu(() => setFolded(true))} aria-label="Collapse demo controls" title="Collapse">
          <Chevron />
        </button>
        <button type="button" className={styles.icon} onClick={toggleMenu} aria-label="Demo menu" aria-haspopup="menu" aria-expanded={!!menu}>
          <MenuDots />
        </button>
      </div>
      <div className={styles.rule} />
      <button type="button" className={styles.go} onClick={step ? take : fromMenu(restart)} disabled={!!step && !step.can} data-done={step ? undefined : "true"}
        title={step ? step.sub : "Start the demo over"} aria-label={step ? step.label : "Restart demo"}>
        <span>{step ? step.verb : "Restart"}</span>
        <GoArrow />
      </button>
      {menu && (
        <div className={styles.menu} data-side={menu} role="menu">
          <button type="button" role="menuitem" onClick={fromMenu(goBack)} disabled={!canGoBack}>Back a step</button>
          <button type="button" role="menuitem" onClick={fromMenu(restart)}>Restart demo</button>
        </div>
      )}
    </div>
  );
}
