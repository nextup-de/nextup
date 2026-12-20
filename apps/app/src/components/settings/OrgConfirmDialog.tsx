"use client";
// Asks before a unit or a role is deleted.
import { useT } from "@/i18n/client";
import type { OrgEditorState } from "./useOrgEditor";
import s from "./settings.module.css";

export function OrgConfirmDialog({ v, demo }: { v: OrgEditorState; demo?: boolean }) {
  const t = useT();
  const { confirm, setConfirm, pending, removeConfirmed } = v;
  if (!confirm) return null;
  return (
    <div className={s.scrim} onClick={() => setConfirm(null)}>
      <div className={s.dialog} role="alertdialog" aria-modal="true" aria-labelledby="org-confirm-title" onClick={(e) => e.stopPropagation()}>
        <h2 id="org-confirm-title" className={s.cardTitle}>
          {confirm.kind === "unit" ? t("settingsOrg.deleteUnitAsk", { name: confirm.unit.name }) : t("settingsOrg.deleteRoleAsk", { name: confirm.role.title })}
        </h2>
        <p className={s.dialogText}>{confirm.kind === "unit" ? t("settingsOrg.deleteUnitText") : t("settingsOrg.deleteRoleText")}</p>
        <div className={s.dialogButtons}>
          <button type="button" className={s.soft} onClick={() => setConfirm(null)}>{t("settingsOrg.cancel")}</button>
          <button type="button" className={s.dangerBtn} disabled={pending || demo} data-testid="settings-org-delete-yes"
            onClick={removeConfirmed}>
            {confirm.kind === "unit" ? t("settingsOrg.deleteUnit") : t("settingsOrg.deleteRole")}
          </button>
        </div>
      </div>
    </div>
  );
}
