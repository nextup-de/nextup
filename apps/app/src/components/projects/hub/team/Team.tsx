"use client";
// Team in the card-and-row style of the redesign: the same people, rights and actions as TeamPanel.
import type { ReducedProject } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import { TeamPeople, type TeamClasses } from "../../TeamPeople";
import { useTeam } from "../../useTeam";
import styles from "./Team.module.css";

const CLASSES: TeamClasses = {
  list: styles.rows, row: styles.row, grow: styles.grow, leadTag: styles.leadTag, load: styles.muted,
  quiet: styles.quiet, inline: styles.inline, form: styles.form, field: styles.field,
};

export function Team({ p }: { p: ReducedProject }) {
  const t = useT();
  const state = useTeam(p);

  return (
    <section className={styles.card} aria-labelledby={"team-" + p.id}>
      <div className={styles.head}>
        {/* Its section (or the page) carries the name: kept for screen readers only (DESIGN_RULES §9). */}
        <h2 id={"team-" + p.id} className="nh-sr">{t("projects.teamTitle")}</h2>
        <span className={styles.muted}>{t("projects.peopleCount", { count: state.team.length })}</span>
      </div>
      <TeamPeople p={p} state={state} c={CLASSES} />
    </section>
  );
}
