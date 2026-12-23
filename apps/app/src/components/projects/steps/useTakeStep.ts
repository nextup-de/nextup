"use client";
// "Take it →" on a step nobody owns: the person looking becomes its owner. The Board and the List both offer it.
import { useAct, useViewer, useWorkspace } from "@/components/workspace/contexts";
import type { ReducedProject } from "@/features/projects/types";
import { teamOf, withIds, type useSend } from "../parts";

export function useTakeStep(p: ReducedProject, send: ReturnType<typeof useSend>): (stepId: string) => void {
  const { seed } = useWorkspace();
  const { actorUserId, persona } = useViewer();
  const act = useAct();
  return (stepId) => {
    if (!actorUserId) return;
    const onTeam = withIds(teamOf(p, seed.seats)).find((m) => m.userId === actorUserId);
    const change = { ownerUserId: actorUserId, owner: onTeam?.name ?? persona.who.name };
    send("project.step.edited", { stepId, ...change }, () => act.project.editStep(p.id, stepId, change));
  };
}
