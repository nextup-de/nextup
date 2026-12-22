"use client";
// Team in the card-and-row style of the redesign: the same people, rights and actions as TeamPanel.
import { DeptChip, PersonFace } from "@/components/ui/elements";
import type { ReducedProject } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import { InvitePanel } from "../../draft/DraftInvites";
import { isCoLead, MemberActions } from "../../MemberActions";
import { useTeam } from "../../useTeam";
import styles from "./Team.module.css";

export function Team({ p }: { p: ReducedProject }) {
  const t = useT();
  const { live, team, others, heirs, canAdd, canHandOver, deptOf, loadOf, add, setAdd, to, setTo, why, setWhy, submitAdd, submitHandOver } = useTeam(p);

  return (
    <section className={styles.card} aria-labelledby={"team-" + p.id}>
      <div className={styles.head}>
        {/* Its section (or the page) carries the name: kept for screen readers only (DESIGN_RULES §9). */}
        <h2 id={"team-" + p.id} className="nh-sr">{t("projects.teamTitle")}</h2>
        <span className={styles.muted}>{t("projects.peopleCount", { count: team.length })}</span>
      </div>
      <ul className={styles.rows}>
        {team.map((m, k) => (
          <li key={m.userId ?? m.name} className={styles.row}>
            <PersonFace name={m.name} size="sm" />
            <span className={styles.grow}>{m.name}{k === 0 && <span className={styles.leadTag}>{t("projects.leadTag")}</span>}{isCoLead(p, m.userId) && <span className={styles.leadTag}>{t("projects.coLeadTag")}</span>}</span>
            {deptOf(m.name) ? <DeptChip name={deptOf(m.name)} /> : null}
            <span className={styles.muted} title={t("projects.openStepsTheyOwn")}>{loadOf(m.userId)}</span>
            {k > 0 && m.userId !== null && live && <MemberActions p={p} who={{ userId: m.userId, name: m.name }} className={styles.quiet} />}
          </li>
        ))}
      </ul>
      {canAdd && (
        <form className={styles.inline} onSubmit={submitAdd}>
          <select className={`nh-input nh-select ${styles.field} ${styles.grow}`} value={add} onChange={(e) => setAdd(e.target.value)} aria-label={t("projects.addToTeam")}>
            <option value="">{t("projects.addSomeone")}</option>
            {others.map((x) => <option key={x.userId} value={x.userId}>{x.name}</option>)}
          </select>
          <button type="submit" className="nh-btn nh-btn-ghost nh-btn-sm" disabled={!add}>{t("projects.add")}</button>
        </form>
      )}
      {canHandOver && (
        <form className={styles.form} onSubmit={submitHandOver} aria-label={t("projects.handOver")}>
          <select className={`nh-input nh-select ${styles.field}`} value={to} onChange={(e) => setTo(e.target.value)} aria-label={t("projects.newLead")}>
            <option value="">{t("projects.handTo")}</option>
            {heirs.map((x) => <option key={x.userId} value={x.userId}>{x.name}</option>)}
          </select>
          {to && <input className={`nh-input ${styles.field}`} value={why} onChange={(e) => setWhy(e.target.value)} placeholder={t("projects.whyOptional")} aria-label={t("projects.whyHandOver")} />}
          {to && <button type="submit" className="nh-btn nh-btn-ghost nh-btn-sm">{t("projects.handOver")}</button>}
        </form>
      )}
      {p.draft && live && <InvitePanel p={p} />}
    </section>
  );
}
