"use client";
// The org editor: the unit tree on the left, the picked unit and its roles on the right. Drawers add
// or edit a unit or a role; a role's seats are linked to members in its drawer. Every change calls a
// server action from src/server/actions/settings/org.ts and shows the refusal's message.
// State lives in useOrgEditor; the tree, detail, drawers and confirm are the Org* files next to this one.
import type { Knowledge } from "@/features/knowledge";
import { orgSummary } from "@/features/settings/org-view";
import { useT } from "@/i18n/client";
import { OrgConfirmDialog } from "./OrgConfirmDialog";
import { OrgRoleDrawer } from "./OrgRoleDrawer";
import { OrgUnitDetail } from "./OrgUnitDetail";
import { OrgUnitDrawer } from "./OrgUnitDrawer";
import { OrgUnitTree } from "./OrgUnitTree";
import type { MemberOption } from "@/features/settings/types";
import { SettingsHead } from "./SettingsParts";
import { useOrgEditor } from "./useOrgEditor";
import s from "./settings.module.css";
import o from "./OrgEditor.module.css";

/** `people`: unit id -> active people, sub-units included (features/settings/org-view peoplePerUnit). Without it, the stored head count. */
type Props = { slug: string; knowledge: Knowledge; members: MemberOption[]; demo?: boolean; showHead?: boolean; people?: Record<string, number> };

export function OrgEditor({ slug, knowledge: k, members, demo, showHead = true, people }: Props) {
  const t = useT();
  const v = useOrgEditor({ slug, knowledge: k, members, people });
  const { error, unitDrawer, roleDrawer, openUnit, openRole } = v;
  const sum = orgSummary(k);
  const errorLine = error ? <p className={s.fieldError} role="alert" data-testid="settings-org-error">{t(error)}</p> : null;

  return (
    <div className={s.page} data-testid="settings-org">
      <div className={s.headRow}>
        {showHead ? <SettingsHead title={t("settingsOrg.navLabel")} lede={t("settingsOrg.orgSummary", { units: String(sum.units), roles: String(sum.roles), vacant: String(sum.vacantSeats) })} /> : <span />}
        <span className={o.headButtons}>
          <button type="button" className={s.soft} onClick={() => openUnit("new")} data-testid="settings-org-open-unit">{t("settingsOrg.unitAdd")}</button>
          {k.units.length ? <button type="button" className={s.save} onClick={() => openRole("new")} data-testid="settings-org-open-role">{t("settingsOrg.roleAdd")}</button> : null}
        </span>
      </div>
      {demo ? <p className={s.cardHint} data-testid="settings-demo-note">{t("settingsCompany.demoData")}</p> : null}
      {!unitDrawer && !roleDrawer ? errorLine : null}

      {k.units.length === 0 ? (
        <section className={`${s.card} ${o.empty}`}>
          <h2 className={s.cardTitle}>{t("settingsOrg.noUnitsTitle")}</h2>
          <p className={s.cardHint}>{t("settingsOrg.noUnitsText")}</p>
          <button type="button" className={s.save} onClick={() => openUnit("new")}>{t("settingsOrg.unitAdd")}</button>
        </section>
      ) : (
        <div className={o.split}>
          <OrgUnitTree v={v} knowledge={k} />
          <OrgUnitDetail v={v} knowledge={k} />
        </div>
      )}

      {unitDrawer ? <OrgUnitDrawer v={v} demo={demo} errorLine={errorLine} /> : null}
      {roleDrawer ? <OrgRoleDrawer v={v} slug={slug} knowledge={k} members={members} demo={demo} errorLine={errorLine} /> : null}
      <OrgConfirmDialog v={v} demo={demo} />
    </div>
  );
}
