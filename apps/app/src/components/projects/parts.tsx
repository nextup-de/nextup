"use client";
// Small pieces every project view shares: who is looking, what they may do (the server's own rules,
// features/projects/permissions, so a button shows only when the event would go through), the
// state chips and the card the list and the desk use.
import Link from "next/link";
import type { SeatRow } from "@/features/auth/identity";
import { useShell, useViewer, useWorkspace } from "@/components/workspace/contexts";
import type { Viewer } from "@/components/workspace/types";
import { PageHeader } from "@/components/ui/elements";
import type { EventPayload } from "@/features/cases/events";
import type { Actor } from "@/features/cases/permissions";
import { updateWeekOf } from "@/features/projects/move-view";
import { mayAppendProject } from "@/features/projects/permissions";
import { openStepsOf } from "@/features/projects/result";
import { stopChoice } from "@/features/projects/stop-choice";
import type { ReducedProject, Step } from "@/features/projects/types";
import type { IdViewer } from "@/features/projects/views";
import { useLocale, useT } from "@/i18n/client";
import styles from "./Projects.module.css";

export { VerdictChip } from "./VerdictChip";
export { DueBadge } from "./DueBadge";
export { nextLine } from "./nextLine";
export { ProjectCard } from "./ProjectCard";

/** Who is looking, by id: the role, the user id and the seats (never the name). */
export const idViewerOf = (viewer: Pick<Viewer, "role" | "actorUserId" | "me">): IdViewer =>
  ({ role: viewer.role, userId: viewer.actorUserId, me: viewer.me });

/** The Actor the server rules are asked with: ids decide, name and handle only label. */
export const actorOf = (viewer: Pick<Viewer, "role" | "persona" | "actorUserId" | "me">): Actor =>
  ({ role: viewer.role, userId: viewer.actorUserId, me: viewer.me, name: viewer.persona.who.name, handle: viewer.persona.who.handle });

/** A person a project can name: a user id and the label to show. */
export type Person = { userId: string; name: string };

/** The people the pickers offer: seats that a user holds (from seed.seats), once per user. */
export function peopleOf(seats: readonly SeatRow[]): Person[] {
  const seen = new Set<string>();
  const out: Person[] = [];
  for (const s of [...seats].sort((a, b) => a.sort - b.sort)) {
    if (s.userId === null || seen.has(s.userId)) continue;
    seen.add(s.userId);
    out.push({ userId: s.userId, name: s.label });
  }
  return out;
}

/** The people on a team that have a user id: only those can be named by id (owner, hand-over). */
export const withIds = (team: { userId: string | null; name: string }[]): Person[] =>
  team.flatMap((m) => (m.userId === null ? [] : [{ userId: m.userId, name: m.name }]));

/** The team of a project, lead first: the user id when the events carried one, and the label to show. */
export function teamOf(p: ReducedProject, seats: readonly SeatRow[]): { userId: string | null; name: string }[] {
  const label = (u: string, fallback: string) => seats.find((s) => s.userId === u)?.label ?? fallback;
  return [
    { userId: p.leadUserId, name: p.lead },
    ...p.memberUserIds.map((u, i) => ({ userId: u as string | null, name: label(u, p.members[i] ?? u) })),
  ];
}

/** What this person may do on `p`, asked of the same rules the server checks before it writes. */
export function useRights(p: ReducedProject) {
  const viewer = useViewer();
  const { S } = useWorkspace();
  const locale = useLocale();
  const actor = actorOf(viewer);
  const check = (type: string, payload: EventPayload = {}) => mayAppendProject(actor, { type, target: p.id, payload }, S, locale);
  const can = (type: string, payload: EventPayload = {}) => check(type, payload).ok;
  return {
    check,
    lead: can("project.member", { userId: "-", name: "-" }),
    hand: can("project.handed", { toUserId: "-", to: "-" }),
    addStep: can("project.step.added", { stepId: "probe", text: "-" }),
    moveStep: (s: Step) => can("project.step.moved", { stepId: s.id, to: "done" }),
    editStep: (s: Step) => can("project.step.edited", { stepId: s.id }),
    removeStep: (s: Step) => can("project.step.edited", { stepId: s.id, removed: true }),
    baseline: can("project.baseline", { none: true, why: "-" }),
    start: can("project.started"),
    // The Done sheet lists every step still open: asked with that list, a valid probe that sends nothing.
    done: can("project.done", openStepsOf(p).length > 0 ? { openSteps: openStepsOf(p).map((s) => ({ stepId: s.id, end: "done" as const })) } : {}),
    stop: can("project.stopped", { why: "-" }),
    // Stopping may send the idea back to its desk: the stopper reopens their own stop's source cases, so it is offered when there are any.
    stopReturn: can("project.stopped", { why: "-" }) && stopChoice(p, S).cases.length > 0,
    link: can("project.linked", { key: "-" }), // a key, not an address: the rules accept only real http(s) addresses
    measure: (check: number) => can("project.measured", { check, value: 0 }),
    confirm: (check: number) => can("project.measure.confirmed", { check }),
    reward: can("project.rewarded"),
    claim: can("project.claimed"),
    // A project that keeps moving: asked of the same rules, with a probe payload that is valid but sends nothing.
    moveDoneBy: can("project.doneby.moved", { doneBy: S.day + 1, why: "-" }),
    pause: can("project.paused", { why: "-", untilDay: S.day + 1 }),
    resume: can("project.resumed"),
    howWeWork: can("project.howwework", { checkInWeekday: 1 }),
    update: updateWeekOf(p, S, can) !== null,
    nameLead: can("project.lead.changed", { toUserId: "-", to: "-" }),
  };
}

/**
 * Send one project event: asked of the rules first, so a refusal says why instead of writing an
 * event the server would turn down. Returns whether it went.
 */
export function useSend(p: ReducedProject) {
  const { showToast } = useShell();
  const { check } = useRights(p);
  return (type: string, payload: EventPayload, go: () => void): boolean => {
    const v = check(type, payload);
    if (!v.ok) { showToast(v.error); return false; }
    go();
    return true;
  };
}

/** Shown instead of a project page while the company does not have projects yet. */
export function ProjectsOff() {
  const { href } = useWorkspace();
  const t = useT();
  return (
    <div className={styles.off}>
      <PageHeader title={t("projects.pageTitle")} lede={t("projects.offSub")} />
      <Link href={href("/feed")} className={styles.back}>{t("projects.backToFeed")}</Link>
    </div>
  );
}
