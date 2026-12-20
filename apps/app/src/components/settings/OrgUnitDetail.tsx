"use client";
// The org editor's right side: the picked unit with its kind, parent and people, and its roles.
import type { Knowledge } from "@/features/knowledge";
import { useFormat, useT } from "@/i18n/client";
import { OrgRoleCard } from "./OrgRoleCard";
import { kindLabel } from "./orgLabels";
import type { OrgEditorState } from "./useOrgEditor";
import s from "./settings.module.css";
import o from "./OrgEditor.module.css";

export function OrgUnitDetail({ v, knowledge: k }: { v: OrgEditorState; knowledge: Knowledge }) {
  const t = useT();
  const fmt = useFormat();
  const { unit, parentOf, peopleOf, openUnit, openRole } = v;
  return (
    <section className={`${s.card} ${o.detail}`}>
      {unit ? (
        <>
          <div className={s.cardHead}>
            <div className={s.cardTitleBox}>
              <h2 className={o.unitTitle}>{[parentOf(unit)?.name, unit.name].filter(Boolean).join(" · ")}</h2>
              <p className={s.cardHint}>
                {[t(kindLabel(unit.kind)), parentOf(unit) ? t("settingsOrg.unitIn", { parent: parentOf(unit)?.name ?? "" }) : null, t("settingsOrg.unitPeople", { n: fmt.number(peopleOf(unit)) })].filter(Boolean).join(" · ")} · <span className={s.mono}>{unit.key}</span>
              </p>
            </div>
            <button type="button" className={s.soft} onClick={() => openUnit(unit)} data-testid="settings-org-unit-edit">{t("settingsOrg.editUnit")}</button>
          </div>
          <h3 className={s.subLabel}>{t("settingsOrg.rolesTitle")}</h3>
          {k.roles.filter((r) => r.orgUnitId === unit.id).length === 0 ? (
            <div className={o.noRoles}>
              <strong>{t("settingsOrg.noRolesTitle")}</strong>
              <span className={s.cardHint}>{t("settingsOrg.noRolesText")}</span>
            </div>
          ) : (
            <ul className={o.roles}>
              {k.roles.filter((r) => r.orgUnitId === unit.id).sort((a, b) => a.sort - b.sort).map((role) => <OrgRoleCard key={role.id} v={v} role={role} />)}
            </ul>
          )}
          <div className={o.addHere}>
            <button type="button" className={s.soft} onClick={() => openRole("new")}>{t("settingsOrg.addRoleHere")}</button>
          </div>
        </>
      ) : <p className={s.cardHint}>{t("settingsOrg.pickUnit")}</p>}
    </section>
  );
}
