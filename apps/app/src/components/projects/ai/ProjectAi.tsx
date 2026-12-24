"use client";
// The NextUp AI side chat on a project's pages (Paper "Project · AI side chat", v2): closed, a tab on the right
// edge shows a corner of the NextUp star like an arrow to pull; on hover the tab comes out a little further.
// Open, the chat is a column on the right, flush with the screen edge, and the page makes room for it.
// A stand-in on a project: only open and close work. The suggestions, Attach and Send do nothing: no server action answers them and no
// event keeps the messages. The idea page's chat (`panel` below) does answer.
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { useT } from "@/i18n/client";
import { ProjectAiPanel } from "./ProjectAiPanel";
import s from "./ProjectAi.module.css";

const CloseContext = createContext<() => void>(() => {});
/** The way to close the column with its closing motion, for a chat that `ProjectAi` draws in it. */
export const useAiClose = (): (() => void) => useContext(CloseContext);

/**
 * The tab or the open chat. Closing plays the panel out first, then hands back to the tab. `panel` is another chat for the
 * same column (the idea page's, components/ideas/ai/IdeaAi.tsx, which answers); it closes through `useAiClose()`.
 */
export function ProjectAi({ open, setOpen, panel }: { open: boolean; setOpen: (open: boolean) => void; panel?: React.ReactNode }) {
  const [closing, setClosing] = useState(false);
  const timer = useRef<number | null>(null);
  useEffect(() => () => { if (timer.current !== null) window.clearTimeout(timer.current); }, []);
  if (!open) return <ProjectAiTab onOpen={() => setOpen(true)} />;
  const done = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    setClosing(false);
    setOpen(false);
  };
  const close = () => {
    if (closing) return;
    setClosing(true);
    // The tab comes back when the column has finished closing; the timer covers reduced motion (no animation).
    timer.current = window.setTimeout(done, 600);
  };
  return (
    <div className={s.col} data-closing={closing} onAnimationEnd={(e) => { if (closing && /Out/.test(e.animationName)) done(); }}>
      {panel ? <CloseContext.Provider value={close}>{panel}</CloseContext.Provider> : <ProjectAiPanel onClose={close} />}
    </div>
  );
}

/** The closed tab. */
function ProjectAiTab({ onOpen }: { onOpen: () => void }) {
  const t = useT();
  return (
    <button type="button" className={s.tab} onClick={onOpen} title={t("projects.aiOpen")} aria-label={t("projects.aiOpen")} data-testid="project-ai-tab">
      <span className={s.tabStar} aria-hidden="true" />
    </button>
  );
}
