"use client";
import { useWorkspace } from "@/components/workspace/contexts";
import type { ReducedProject } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import styles from "./Projects.module.css";

/** "Due 3 Oct" or "2 days late", with whom a late move sits now. Nothing when nothing is due. */
export function DueBadge({ p }: { p: ReducedProject }) {
  const { S, f } = useWorkspace();
  const t = useT();
  if (p.dueDay === null) return null;
  const late = S.day - p.dueDay;
  return (
    <span className={styles.due} data-late={p.overdue ? "true" : undefined}>
      {p.overdue ? (p.escalated ? t("projects.dueLateWith", { late: t("projects.dueLate", { count: late }), name: p.escalated.to }) : t("projects.dueLate", { count: late })) : t("projects.dueOn", { day: f(p.dueDay) })}
    </span>
  );
}
