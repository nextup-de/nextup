"use client";
// The raise page of the static demo: the app's own, with the demo script (features/demo/idea-script.ts) as its conversation.
import { Raise } from "@/components/ideas/Raise";
import type { RaiseScript } from "@/components/ideas/raiseScript";
import {
  DEMO_CASE, SCRIPT_MOVES, SCRIPT_THINK_MS, scriptDials, scriptOverall, scriptRail, scriptReply, scriptStep,
} from "@/features/demo/idea-script";

const SCRIPT: RaiseScript = {
  step: scriptStep, reply: scriptReply, thinkMs: SCRIPT_THINK_MS, rail: scriptRail, moves: (answer) => SCRIPT_MOVES[answer],
  dials: scriptDials, overall: scriptOverall, outgoing: DEMO_CASE,
};

export function DemoRaise() {
  return <Raise script={SCRIPT} />;
}
