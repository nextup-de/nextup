"use client";
import { MILESTONE_KEYS, type MilestonesKey } from "@/features/projects/milestones-view";
import { useT } from "@/i18n/client";

/** The Milestones tool's words by their short names. */
export function useMilestoneText() {
  const t = useT();
  return (key: MilestonesKey, params?: Record<string, string | number>) => t(MILESTONE_KEYS[key], params);
}
