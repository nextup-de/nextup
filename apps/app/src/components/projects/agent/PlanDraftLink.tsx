"use client";
// On a draft project whose case has a planning draft: a link to the case, where the draft is shown read-only and labelled AI
// (the agent's panel). Only for who may know that a draft exists (the desk, managers, the people invited to the discussion, the raiser).
import Link from "next/link";
import { useMemo } from "react";
import { useViewer, useWorkspace } from "@/components/workspace/contexts";
import { maySeePlanExists } from "@/features/agent/permissions";
import { agentStateOf } from "@/features/agent/reduce";
import type { ReducedProject } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import styles from "./Agent.module.css";
import { ideaPath } from "@/features/ideas/page-path";

export function PlanDraftLink({ p }: { p: ReducedProject }) {
  const { S, log, href, flag, serverMode, demo, seed } = useWorkspace();
  const { actorUserId, role, me } = useViewer();
  const t = useT();
  const real = flag("agent") && serverMode && !demo;
  const agent = useMemo(() => (real ? agentStateOf(log, S) : null), [real, log, S]);
  const kase = S.cases.find((c) => p.sources.includes(c.id));
  if (!agent || !kase || (agent.plans[kase.id]?.length ?? 0) === 0) return null;
  if (!maySeePlanExists({ userId: actorUserId, role: role, me: me }, kase, seed.seats ?? [])) return null;
  return (
    <p className={styles.hint} data-testid="plan-draft-link">
      <Link href={href(ideaPath(kase.id))} className={styles.link}>{t("projectAgent.planLink")}</Link>
    </p>
  );
}
