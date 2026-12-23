"use client";
// The card the list and the desk use: the project's label and verdict, title, lead and team, its board in one
// line, the next thing that happens to it and when it is due.
import Link from "next/link";
import { useViewer, useWorkspace } from "@/components/workspace/contexts";
import { ProgressBar } from "@/components/ui/elements";
import { board, nextMove, projectLabel } from "@/features/projects/selectors";
import type { ReducedProject } from "@/features/projects/types";
import { columnLabel } from "@/features/projects/views";
import { useLocale, useT } from "@/i18n/client";
import { DueBadge } from "./DueBadge";
import { nextLine } from "./nextLine";
import { VerdictChip } from "./VerdictChip";
import styles from "./Projects.module.css";

export function ProjectCard({ p, note }: { p: ReducedProject; note?: string }) {
  const { S, f, href } = useWorkspace();
  const { actorUserId, role } = useViewer();
  const t = useT();
  const locale = useLocale();
  // The lead's move is theirs to read; a manager records the reward.
  const lead = (actorUserId !== null && p.leadUserId === actorUserId) || (role === "manager" && p.rewardDue);
  const mine = lead && nextMove(p, S.day) !== null;
  return (
    <Link href={href("/projects/" + p.id)} className={styles.card} aria-label={projectLabel(p) + " " + p.title}>
      <span className={styles.cardTop}>
        <span className={styles.code}>{projectLabel(p)}</span>
        <VerdictChip verdict={p.verdict} />
      </span>
      <span className={styles.cardTitle}>{p.title}</span>
      <span className={styles.cardMeta}>{t("projects.cardLead", { name: p.lead })}{p.members.length ? " · " + t("projects.peopleCount", { count: p.members.length + 1 }) : ""}</span>
      {p.steps.length > 0 && <StepsBar p={p} />}
      <span className={styles.cardFoot}>
        <span className={styles.next} data-mine={mine ? "true" : undefined}>{note ?? (mine ? t("projects.yourMove") + ": " : "") + nextLine(p, S.day, f, lead, t, locale)}</span>
        <DueBadge p={p} />
      </span>
    </Link>
  );
}

/** The board in one line: done, doing, blocked and to do as one bar, with the count. */
function StepsBar({ p }: { p: ReducedProject }) {
  const { S } = useWorkspace();
  const t = useT();
  const locale = useLocale();
  const by = board(p);
  const cols = (["done", "doing", "blocked", "todo"] as const).filter((c) => by[c].length > 0);
  // A running project's line below already says "x of y steps done": here only what needs attention.
  const late = p.steps.filter((s) => s.column !== "done" && s.dueDay !== null && S.day > s.dueDay).length;
  const bits = [
    p.status !== "running" ? t("projects.cardStepsFraction", { done: by.done.length, total: p.steps.length }) : "",
    by.blocked.length ? t("projects.countBlocked", { count: by.blocked.length }) : "",
    late ? t("projects.countLate", { count: late }) : "",
  ].filter(Boolean);
  return (
    <span className={styles.cardSteps}>
      <ProgressBar done={by.done.length} doing={by.doing.length} blocked={by.blocked.length} open={by.todo.length} label={cols.map((c) => by[c].length + " " + columnLabel(c, locale)).join(", ")} />
      {bits.length > 0 && <span className={styles.cardStepsText}>{bits.join(" · ")}</span>}
    </span>
  );
}
