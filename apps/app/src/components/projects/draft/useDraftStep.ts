"use client";
// Which step of the setup is on screen. It opens on the first one still open (the start once all are done), or on the team for a link to
// an invitation (#invite-…). A save keeps the step on screen, so what was saved shows; Next (then the main button) moves on.
import { useState, useSyncExternalStore } from "react";
import type { DraftView } from "@/features/projects/draft";
import { STEPS, type SetupStep } from "./DraftProgress";

const onHash = (fn: () => void) => { window.addEventListener("hashchange", fn); return () => window.removeEventListener("hashchange", fn); };

const OPTIONAL: ReadonlySet<SetupStep> = new Set(["template", "team"]);

/**
 * Whoever is asked to confirm the baseline (their inbox row links here) lands on the baseline, where the button is. Template and team are
 * optional and the Set up window already asked for pages and people (Kevin, 7 Dec 2026): the page opens on the first step Start still
 * needs, never on an optional one; the stepper still reaches them.
 */
function firstOpenStep(view: DraftView): SetupStep {
  if (view.may.confirmBaseline) return "baseline";
  return STEPS.find((k) => k !== "start" && !OPTIONAL.has(k) && view.checklist[k] !== "done") ?? "start";
}

export function useDraftStep(view: DraftView) {
  const [opened] = useState<SetupStep>(() => firstOpenStep(view));
  const [picked, pick] = useState<SetupStep | null>(null);
  const invited = useSyncExternalStore(onHash, () => window.location.hash.startsWith("#invite-"), () => false);
  const step: SetupStep = picked ?? (invited ? "team" : opened);
  return {
    step, pick: (k: SetupStep) => pick(k),
    done: step !== "start" && view.checklist[step] === "done",
    optional: OPTIONAL.has(step),
    /** On to the next step still open (the start once all are done). */
    toNextOpen: (from: SetupStep) =>
      pick(STEPS.slice(STEPS.indexOf(from) + 1).find((k) => k === "start" || view.checklist[k] !== "done") ?? "start"),
  };
}
