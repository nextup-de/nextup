"use client";
// The drawer to add or edit a role: title, unit, who it reports to, its seats (edit only), what it decides and
// its spend limit. A refusal because a route still points at the role links to the routing table.
import Link from "next/link";
import type { ReactNode } from "react";
import type { Knowledge } from "@/features/knowledge";
import { useT } from "@/i18n/client";
import { ChipField } from "./ChipField";
import type { MemberOption } from "../../features/settings/types";
import { OrgSeatEditor } from "./OrgSeatEditor";
import type { OrgEditorState } from "./useOrgEditor";
import s from "./settings.module.css";
import o from "./OrgEditor.module.css";

type Props = { v: OrgEditorState; slug: string; knowledge: Knowledge; members: MemberOption[]; demo?: boolean; errorLine: ReactNode };

export function OrgRoleDrawer({ v, slug, knowledge: k, members, demo, errorLine }: Props) {
  const t = useT();
  const { roleEdit, unit, rows, error, setRoleDrawer, saveRole, setConfirm, pending } = v;
  const bossOptions = (self: string | null) => (
    <>
      <option value="">{t("settingsOrg.roleNoBoss")}</option>
      {k.roles.filter((r) => r.id !== self).map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}
    </>
  );
  return (
    <div className={s.scrim} onClick={() => setRoleDrawer(null)}>
      <form key={roleEdit?.id ?? "new"} className={s.drawer} role="dialog" aria-modal="true" aria-labelledby="role-drawer-title" onClick={(e) => e.stopPropagation()} onSubmit={saveRole} data-testid="settings-org-role-drawer">
        <div className={s.drawerHead}>
          <h2 id="role-drawer-title" className={s.drawerTitle}>{roleEdit ? roleEdit.title : t("settingsOrg.newRole")}</h2>
          <button type="button" className={s.close} aria-label={t("settingsOrg.close")} onClick={() => setRoleDrawer(null)}>×</button>
        </div>
        <div className={s.drawerBody}>
          {error === "settingsOrg.errRoleOnRoute" ? (
            <div className={o.refusal} role="alert">{t(error)}<Link href={`/${slug}/settings/routing`}>{t("settingsOrg.routingTitle")} →</Link></div>
          ) : null}
          <label className={s.field}><span className={s.label}>{t("settingsOrg.roleTitle")}</span>
            <input className={s.input} name="title" required defaultValue={roleEdit?.title ?? ""} autoFocus data-testid="settings-org-role-title" /></label>
          <div className={o.pair}>
            <label className={s.field}><span className={s.label}>{t("settingsOrg.roleUnit")}</span>
              <select className={s.input} name="orgUnitId" defaultValue={roleEdit?.orgUnitId ?? unit?.id ?? rows[0]?.unit.id}>
                {rows.map(({ unit: u, depth }) => <option key={u.id} value={u.id}>{"– ".repeat(depth) + u.name}</option>)}
              </select></label>
            <label className={s.field}><span className={s.label}>{t("settingsOrg.roleReportsTo")}</span>
              <select className={s.input} name="reportsToId" defaultValue={roleEdit?.reportsToId ?? ""} data-testid="settings-org-role-reports">{bossOptions(roleEdit?.id ?? null)}</select></label>
          </div>
          {roleEdit ? <OrgSeatEditor v={v} roleId={roleEdit.id} slug={slug} members={members} demo={demo} /> : null}
          <div className={s.field}>
            <span className={s.label}>{t("settingsOrg.decides")}</span>
            <ChipField name="decides" initial={roleEdit?.decides ?? []} label={t("settingsOrg.addDecision")} />
          </div>
          <label className={s.field}><span className={s.label}>{t("settingsOrg.spendLimit")}</span>
            <span className={s.inline}>
              <input className={s.input} data-size="money" name="spend" type="number" min={0} defaultValue={roleEdit?.spendLimitEur ?? ""} />
              <span className={s.unit}>€</span>
              <span className={s.mute}>{t("settingsOrg.spendEmpty")}</span>
            </span></label>
          {error !== "settingsOrg.errRoleOnRoute" ? errorLine : null}
        </div>
        <div className={s.drawerFoot} data-bottom-bar="">
          {roleEdit ? <button type="button" className={s.ghostDanger} onClick={() => setConfirm({ kind: "role", role: roleEdit })} data-testid="settings-org-role-remove">{t("settingsOrg.deleteRole")}</button> : <span />}
          <span className={s.dialogButtons}>
            <button type="button" className={s.soft} onClick={() => setRoleDrawer(null)}>{t("settingsOrg.cancel")}</button>
            <button type="submit" className={s.save} disabled={pending || demo} data-testid={roleEdit ? "settings-org-role-save" : "settings-org-role-add"}>{t("settingsOrg.save")}</button>
          </span>
        </div>
      </form>
    </div>
  );
}
