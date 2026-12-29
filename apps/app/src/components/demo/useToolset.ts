"use client";
// The dev panel's switches as one object (useDemoTools): who to be, the demo's data, and the page's look.
import { useMemo } from "react";
import type { DemoToolsArgs } from "@/components/workspace/demoParts";
import type { DemoTools } from "@/components/workspace/types";
import { normalizeDots, type Dots } from "@/features/design/dots";
import { setPrefs } from "@/lib/browser-prefs";
import { setDemoSwitch } from "./demoSwitch";
import { useDemoToolbox } from "./useDemoToolbox";
import { usePersonaSwitch } from "./usePersonaSwitch";

export function useToolset(args: DemoToolsArgs): DemoTools {
  const { slug, demo, look: { motion, roundCorners, blackAccent, dots, dotsCustom } } = args;
  const { setRole, setLeadAs } = usePersonaSwitch(args);
  const { resetDemo, deleteAdded, addSampleProject, copySnippet } = useDemoToolbox(args);
  const prefActs = useMemo(() => ({
    toggleDemo: () => setDemoSwitch(slug, !demo),
    setMotion: (on: boolean) => setPrefs(slug, { motion: on }),
    setRoundCorners: (on: boolean) => setPrefs(slug, { roundCorners: on }),
    setBlackAccent: (on: boolean) => setPrefs(slug, { blackAccent: on }),
    setDots: (patch: Partial<Dots>) => setPrefs(slug, normalizeDots({ ...dots, ...patch })),
    resetDots: () => setPrefs(slug, { dotsStrength: undefined, dotSpacing: undefined }),
    setDept: (id: string) => setPrefs(slug, { dept: id }),
  }), [slug, demo, dots]);
  // One object for as long as nothing in it changes: its readers render when it is a new one.
  return useMemo<DemoTools>(() => ({
    setRole, setLeadAs, motion, roundCorners, blackAccent, dots, dotsCustom, ...prefActs, resetDemo, deleteAdded, copySnippet, addSampleProject,
  }), [setRole, setLeadAs, motion, roundCorners, blackAccent, dots, dotsCustom, prefActs, resetDemo, deleteAdded, copySnippet, addSampleProject]);
}
