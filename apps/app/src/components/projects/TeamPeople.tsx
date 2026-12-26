"use client";
// The people of a project and what the viewer may do about them: take off, co-lead, add, hand over the lead, invite. One
// markup for its two places, TeamPanel (ProjectTeam.tsx) and Team (hub/team/Team.tsx); each brings its own classes.
import type { ReactNode } from "react";
import { DeptChip, PersonFace } from "@/components/ui/elements";
import type { ReducedProject } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import { InvitePanel } from "./draft/DraftInvites";
import { isCoLead, MemberActions } from "./MemberActions";
import type { useTeam } from "./useTeam";

export type TeamClasses = Record<"list" | "row" | "grow" | "leadTag" | "load" | "quiet" | "inline" | "form" | "field", string>;

export function TeamPeople({ p, state, c, below, bare, handOverRow = (button) => button }: {
  p: ReducedProject; state: ReturnType<typeof useTeam>; c: TeamClasses;
  /** A person's buttons on a line of their own. */
  below?: boolean;
  /** Inside a block that carries the title already. */
  bare?: boolean;
  /** Around the hand-over's button, where the place sets it in a row. */
  handOverRow?: (button: ReactNode) => ReactNode;
}) {
  const t = useT();
  const { live, team, others, heirs, canAdd, canHandOver, deptOf, loadOf, add, setAdd, to, setTo, why, setWhy, submitAdd, submitHandOver } = state;
  return (
    <>
      <ul className={c.list}>
        {team.map((m, k) => (
          <li key={m.userId ?? m.name} className={c.row}>
            <PersonFace name={m.name} size="sm" />
            <span className={c.grow}>
              {m.name}
              {k === 0 && <span className={c.leadTag}>{t("projects.leadTag")}</span>}
              {isCoLead(p, m.userId) && <span className={c.leadTag}>{t("projects.coLeadTag")}</span>}
            </span>
            {deptOf(m.name) ? <DeptChip name={deptOf(m.name)} /> : null}
            <span className={c.load} title={t("projects.openStepsTheyOwn")}>{loadOf(m.userId)}</span>
            {k > 0 && m.userId !== null && live && <MemberActions p={p} who={{ userId: m.userId, name: m.name }} className={c.quiet} below={below} />}
          </li>
        ))}
      </ul>
      {canAdd && (
        <form className={c.inline} onSubmit={submitAdd}>
          <select className={`nh-input nh-select ${c.field} ${c.grow}`} value={add} onChange={(e) => setAdd(e.target.value)}
            aria-label={t("projects.addToTeam")}>
            <option value="">{t("projects.addSomeone")}</option>
            {others.map((x) => <option key={x.userId} value={x.userId}>{x.name}</option>)}
          </select>
          <button type="submit" className="nh-btn nh-btn-ghost nh-btn-sm" disabled={!add}>{t("projects.add")}</button>
        </form>
      )}
      {canHandOver && (
        <form className={c.form} onSubmit={submitHandOver} aria-label={t("projects.handOver")}>
          <select className={`nh-input nh-select ${c.field}`} value={to} onChange={(e) => setTo(e.target.value)} aria-label={t("projects.newLead")}>
            <option value="">{t("projects.handTo")}</option>
            {heirs.map((x) => <option key={x.userId} value={x.userId}>{x.name}</option>)}
          </select>
          {to && (
            <input className={`nh-input ${c.field}`} value={why} onChange={(e) => setWhy(e.target.value)}
              placeholder={t("projects.whyOptional")} aria-label={t("projects.whyHandOver")} />
          )}
          {to && handOverRow(<button type="submit" className="nh-btn nh-btn-ghost nh-btn-sm">{t("projects.handOver")}</button>)}
        </form>
      )}
      {/* A project a draft opened keeps inviting after the start: a sponsor can still be named, an invitee still answers. */}
      {p.draft && live && <InvitePanel p={p} bare={bare} />}
    </>
  );
}
