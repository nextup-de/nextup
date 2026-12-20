"use client";
// One role of the picked unit: who it reports to, what it decides, its spend limit and its seats.
import type { RoleRow } from "@/features/knowledge";
import { shortName } from "@/features/settings/routing-view";
import { useFormat, useT } from "@/i18n/client";
import { PersonFace } from "@/components/ui/elements";
import type { OrgEditorState } from "./useOrgEditor";
import s from "./settings.module.css";
import o from "./OrgEditor.module.css";

export function OrgRoleCard({ v, role }: { v: OrgEditorState; role: RoleRow }) {
  const t = useT();
  const fmt = useFormat();
  const { seatsOf, openRole, roleTitle, memberName } = v;
  const seats = seatsOf(role.id);
  return (
    <li className={o.role} data-testid={`settings-org-role-${role.id}`}>
      <div className={o.roleHead}>
        <strong>{role.title}</strong>
        <button type="button" className={o.textBtn} onClick={() => openRole(role)} data-testid="settings-org-role-edit">{t("settingsOrg.edit")}</button>
      </div>
      <dl className={o.facts}>
        {role.reportsToId ? <><dt>{t("settingsOrg.roleReportsTo")}</dt><dd>{roleTitle(role.reportsToId)}</dd></> : null}
        {role.decides.length ? <><dt>{t("settingsOrg.decides")}</dt><dd>{role.decides.join(" · ")}</dd></> : null}
        {role.spendLimitEur !== null ? <><dt>{t("settingsOrg.spendLimit")}</dt><dd>{fmt.euro(role.spendLimitEur)}</dd></> : null}
        <dt>{t("settingsOrg.seats")}</dt>
        <dd className={o.seatChips}>
          {seats.filter((h) => h.userId).map((h) => (
            <span key={h.id} className={o.person}><PersonFace name={memberName(h.userId) ?? h.name} size="sm" />{shortName(memberName(h.userId) ?? h.name)}</span>
          ))}
          {seats.some((h) => !h.userId) || seats.length === 0 ? <span className={s.vacant}>{t("settingsOrg.vacant")}</span> : null}
          {seats.some((h) => !h.userId) || seats.length === 0 ? <span className={o.vacantNote}>{t("settingsOrg.vacantNote")}</span> : null}
        </dd>
      </dl>
    </li>
  );
}
