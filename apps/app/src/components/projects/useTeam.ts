"use client";
// What the two Team views of a project share (TeamPanel in ProjectTeam.tsx, Team in hub/team/Team.tsx): the people and what each carries, who may
// still be added or take the lead, and the two forms. Their markup is TeamPeople.tsx; each view keeps its own styles.
import { useState, type FormEvent } from "react";
import { useAct, useWorkspace } from "@/components/workspace/contexts";
import type { ReducedProject } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import { peopleOf } from "@/components/workspace/viewer";
import { teamOf, useRights, useSend, withIds } from "./parts";

export function useTeam(p: ReducedProject) {
  const { seed } = useWorkspace();
  const act = useAct();
  const t = useT();
  const r = useRights(p);
  const send = useSend(p);
  const [add, setAdd] = useState("");
  const [to, setTo] = useState("");
  const [why, setWhy] = useState("");
  const live = p.status !== "stopped" && p.status !== "recognised";
  const team = teamOf(p, seed.seats);
  const onTeam = new Set(team.map((m) => m.userId));
  const others = peopleOf(seed.seats).filter((x) => !onTeam.has(x.userId));
  const heirs = withIds(team.slice(1));
  const openSteps = (userId: string | null) => userId === null ? 0 : p.steps.filter((s) => s.ownerUserId === userId && s.column !== "done").length;

  return {
    live, team, others, heirs,
    canAdd: r.lead && live && others.length > 0,
    canHandOver: r.hand && heirs.length > 0,
    /** The department the company's org chart gives a person; nobody on the chart, no chip. */
    deptOf: (name: string) => seed.people.find((x) => x.name === name)?.dept ?? "",
    /** How much of the board a person carries, "3 open"; empty when nothing. */
    loadOf: (userId: string | null) => openSteps(userId) ? t("projects.openCount", { count: openSteps(userId) }) : "",
    add, setAdd, to, setTo, why, setWhy,
    submitAdd(e: FormEvent) {
      e.preventDefault();
      const who = others.find((x) => x.userId === add);
      if (who && send("project.member", { userId: who.userId, name: who.name }, () => act.project.member(p.id, who, true))) setAdd("");
    },
    submitHandOver(e: FormEvent) {
      e.preventDefault();
      const next = heirs.find((x) => x.userId === to);
      if (next && send("project.handed", { toUserId: next.userId, to: next.name }, () => act.project.hand(p.id, next, why.trim() || undefined))) { setTo(""); setWhy(""); }
    },
  };
}
