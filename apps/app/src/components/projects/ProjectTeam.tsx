"use client";
// Beside the board: who works on it (add, remove, hand over the lead), the tools the work lives in
// (Jira syncs from the app once the company's admin switched it on; Azure DevOps, Planner, Teams,
// SharePoint, Polarion and codebeamer keep their links and keys), and - below the board - one activity feed: what was said and everything that
// happened, newest first.
import type { ReducedProject } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import styles from "./Projects.module.css";
import { TeamPeople, type TeamClasses } from "./TeamPeople";
import { useTeam } from "./useTeam";

export { ToolsPanel } from "./ToolsPanel";
export { ActivityPanel } from "./ActivityPanel";

const CLASSES: TeamClasses = {
  list: styles.people, row: styles.person, grow: styles.grow, leadTag: styles.leadTag, load: styles.load,
  quiet: styles.quiet, inline: styles.inline, form: styles.form, field: styles.input,
};

/** `bare`: inside the Overview's Team line, which carries the title and the head count: one team block (DESIGN_RULES §9). */
export function TeamPanel({ p, bare = false }: { p: ReducedProject; bare?: boolean }) {
  const t = useT();
  const state = useTeam(p);

  return (
    <section className={bare ? undefined : styles.railSection} aria-labelledby={bare ? undefined : "team-" + p.id} aria-label={bare ? t("projects.teamTitle") : undefined}>
      {!bare && <div className={styles.panelHead}>
        <h2 id={"team-" + p.id} className={styles.h3}>{t("projects.teamTitle")}</h2>
        <span className={styles.muted}>{t("projects.peopleCount", { count: state.team.length })}</span>
      </div>}
      <TeamPeople p={p} state={state} c={CLASSES} below bare={bare} handOverRow={(button) => <span className={styles.actionRow}>{button}</span>} />
    </section>
  );
}
