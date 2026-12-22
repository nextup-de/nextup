"use client";
// Beside the board: who works on it (add, remove, hand over the lead), the tools the work lives in
// (Jira syncs from the app once the company's admin switched it on; Azure DevOps, Planner, Teams,
// SharePoint, Polarion and codebeamer keep their links and keys), and - below the board - one activity feed: what was said and everything that
// happened, newest first.
import { DeptChip, PersonFace } from "@/components/ui/elements";
import type { ReducedProject } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import { InvitePanel } from "./draft/DraftInvites";
import { isCoLead, MemberActions } from "./MemberActions";
import styles from "./Projects.module.css";
import { useTeam } from "./useTeam";

export { ToolsPanel } from "./ToolsPanel";
export { ActivityPanel } from "./ActivityPanel";

/** `bare`: inside the Overview's Team line, which carries the title and the head count: one team block (DESIGN_RULES §9). */
export function TeamPanel({ p, bare = false }: { p: ReducedProject; bare?: boolean }) {
  const t = useT();
  const { live, team, others, heirs, canAdd, canHandOver, deptOf, loadOf, add, setAdd, to, setTo, why, setWhy, submitAdd, submitHandOver } = useTeam(p);

  return (
    <section className={bare ? undefined : styles.railSection} aria-labelledby={bare ? undefined : "team-" + p.id} aria-label={bare ? t("projects.teamTitle") : undefined}>
      {!bare && <div className={styles.panelHead}>
        <h2 id={"team-" + p.id} className={styles.h3}>{t("projects.teamTitle")}</h2>
        <span className={styles.muted}>{t("projects.peopleCount", { count: team.length })}</span>
      </div>}
      <ul className={styles.people}>
        {team.map((m, k) => (
          <li key={m.userId ?? m.name} className={styles.person}>
            <PersonFace name={m.name} size="sm" />
            <span className={styles.grow}>{m.name}{k === 0 && <span className={styles.leadTag}>{t("projects.leadTag")}</span>}{isCoLead(p, m.userId) && <span className={styles.leadTag}>{t("projects.coLeadTag")}</span>}</span>
            {deptOf(m.name) ? <DeptChip name={deptOf(m.name)} /> : null}
            <span className={styles.load} title={t("projects.openStepsTheyOwn")}>{loadOf(m.userId)}</span>
            {k > 0 && m.userId !== null && live && <MemberActions p={p} who={{ userId: m.userId, name: m.name }} className={styles.quiet} below />}
          </li>
        ))}
      </ul>
      {canAdd && (
        <form className={styles.inline} onSubmit={submitAdd}>
          <select className={`nh-input nh-select ${styles.input} ${styles.grow}`} value={add} onChange={(e) => setAdd(e.target.value)} aria-label={t("projects.addToTeam")}>
            <option value="">{t("projects.addSomeone")}</option>
            {others.map((x) => <option key={x.userId} value={x.userId}>{x.name}</option>)}
          </select>
          <button type="submit" className="nh-btn nh-btn-ghost nh-btn-sm" disabled={!add}>{t("projects.add")}</button>
        </form>
      )}
      {canHandOver && (
        <form className={styles.form} onSubmit={submitHandOver} aria-label={t("projects.handOver")}>
          <select className={`nh-input nh-select ${styles.input}`} value={to} onChange={(e) => setTo(e.target.value)} aria-label={t("projects.newLead")}>
            <option value="">{t("projects.handTo")}</option>
            {heirs.map((x) => <option key={x.userId} value={x.userId}>{x.name}</option>)}
          </select>
          {to && <input className={`nh-input ${styles.input}`} value={why} onChange={(e) => setWhy(e.target.value)} placeholder={t("projects.whyOptional")} aria-label={t("projects.whyHandOver")} />}
          {to && <span className={styles.actionRow}><button type="submit" className="nh-btn nh-btn-ghost nh-btn-sm">{t("projects.handOver")}</button></span>}
        </form>
      )}
      {/* A project a draft opened keeps inviting after the start: a sponsor can still be named, an invitee still answers. */}
      {p.draft && live && <InvitePanel p={p} bare={bare} />}
    </section>
  );
}
