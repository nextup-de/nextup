"use client";
// Beside the board: who works on it (add, remove, hand over the lead), the tools the work lives in
// (Jira syncs from the app once the company's admin switched it on; Azure DevOps, Planner, Teams,
// SharePoint, Polarion and codebeamer keep their links and keys), and - below the board - one activity feed: what was said and everything that
// happened, newest first.
import { useState } from "react";
import { useDemo } from "@/components/dashboard/DemoProvider";
import { DeptChip, PersonFace } from "@/components/ui/elements";
import type { ReducedProject } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import { InvitePanel } from "./draft/DraftInvites";
import { isCoLead, MemberActions } from "./MemberActions";
import { peopleOf, teamOf, useRights, useSend, withIds } from "./parts";
import styles from "./Projects.module.css";

export { ToolsPanel } from "./ToolsPanel";
export { ActivityPanel } from "./ActivityPanel";

/** `bare`: inside the Overview's Team line, which carries the title and the head count: one team block (DESIGN_RULES §9). */
export function TeamPanel({ p, bare = false }: { p: ReducedProject; bare?: boolean }) {
  const { act, seed } = useDemo();
  const t = useT();
  const r = useRights(p);
  const send = useSend(p);
  const [add, setAdd] = useState("");
  const [to, setTo] = useState("");
  const [why, setWhy] = useState("");
  const live = p.status !== "stopped" && p.status !== "recognised";
  const team = teamOf(p, seed.seats);
  // The department the company's org chart gives a person; nobody on the chart, no chip.
  const deptOf = (name: string) => seed.people.find((x) => x.name === name)?.dept ?? "";
  const onTeam = new Set(team.map((m) => m.userId));
  const others = peopleOf(seed.seats).filter((x) => !onTeam.has(x.userId));
  // How much of the board each person carries: open steps they own.
  const load = (userId: string | null) => userId === null ? 0 : p.steps.filter((s) => s.ownerUserId === userId && s.column !== "done").length;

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
            <span className={styles.load} title={t("projects.openStepsTheyOwn")}>{load(m.userId) ? t("projects.openCount", { count: load(m.userId) }) : ""}</span>
            {k > 0 && m.userId !== null && live && <MemberActions p={p} who={{ userId: m.userId, name: m.name }} className={styles.quiet} below />}
          </li>
        ))}
      </ul>
      {r.lead && live && others.length > 0 && (
        <form className={styles.inline} onSubmit={(e) => { e.preventDefault(); const who = others.find((x) => x.userId === add); if (who && send("project.member", { userId: who.userId, name: who.name }, () => act.project.member(p.id, who, true))) setAdd(""); }}>
          <select className={`nh-input nh-select ${styles.input} ${styles.grow}`} value={add} onChange={(e) => setAdd(e.target.value)} aria-label={t("projects.addToTeam")}>
            <option value="">{t("projects.addSomeone")}</option>
            {others.map((x) => <option key={x.userId} value={x.userId}>{x.name}</option>)}
          </select>
          <button type="submit" className="nh-btn nh-btn-ghost nh-btn-sm" disabled={!add}>{t("projects.add")}</button>
        </form>
      )}
      {r.hand && withIds(team.slice(1)).length > 0 && (
        <form className={styles.form} onSubmit={(e) => { e.preventDefault(); const next = withIds(team.slice(1)).find((x) => x.userId === to); if (next && send("project.handed", { toUserId: next.userId, to: next.name }, () => act.project.hand(p.id, next, why.trim() || undefined))) { setTo(""); setWhy(""); } }} aria-label={t("projects.handOver")}>
          <select className={`nh-input nh-select ${styles.input}`} value={to} onChange={(e) => setTo(e.target.value)} aria-label={t("projects.newLead")}>
            <option value="">{t("projects.handTo")}</option>
            {withIds(team.slice(1)).map((x) => <option key={x.userId} value={x.userId}>{x.name}</option>)}
          </select>
          {to && <input className={`nh-input ${styles.input}`} value={why} onChange={(e) => setWhy(e.target.value)} placeholder={t("projects.whyOptional")} aria-label={t("projects.whyHandOver")} />}
          {to && <span className={styles.actionRow}><button type="submit" className="nh-btn nh-btn-ghost nh-btn-sm">{t("projects.handOver")}</button></span>}
        </form>
      )}
      {/* A project a draft opened keeps inviting after the start (P6.5): a sponsor can still be named, an invitee still answers. */}
      {p.draft && live && <InvitePanel p={p} bare={bare} />}
    </section>
  );
}
