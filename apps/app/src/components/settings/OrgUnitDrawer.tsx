"use client";
// The drawer to add or edit an org unit: key (new only), name, kind, parent and head count.
import type { ReactNode } from "react";
import { UNIT_KINDS } from "@/features/org-edit";
import { useT } from "@/i18n/client";
import { KIND_LABEL } from "./orgLabels";
import type { OrgEditorState } from "./useOrgEditor";
import s from "./settings.module.css";
import o from "./OrgEditor.module.css";

export function OrgUnitDrawer({ v, demo, errorLine }: { v: OrgEditorState; demo?: boolean; errorLine: ReactNode }) {
  const t = useT();
  const { unitEdit, unit, rows, setUnitDrawer, saveUnit, setConfirm, pending } = v;
  const unitOptions = (self: string | null) => (
    <>
      <option value="">{t("settingsOrg.unitNoParent")}</option>
      {rows.filter((r) => r.unit.id !== self).map(({ unit: u, depth }) => <option key={u.id} value={u.id}>{"– ".repeat(depth) + u.name}</option>)}
    </>
  );
  return (
    <div className={s.scrim} onClick={() => setUnitDrawer(null)}>
      <form key={unitEdit?.id ?? "new"} className={s.drawer} role="dialog" aria-modal="true" aria-labelledby="unit-drawer-title" onClick={(e) => e.stopPropagation()} onSubmit={saveUnit} data-testid="settings-org-unit-drawer">
        <div className={s.drawerHead}>
          <h2 id="unit-drawer-title" className={s.drawerTitle}>{unitEdit ? t("settingsOrg.editUnit") : t("settingsOrg.newUnit")}</h2>
          <button type="button" className={s.close} aria-label={t("settingsOrg.close")} onClick={() => setUnitDrawer(null)}>×</button>
        </div>
        <div className={s.drawerBody}>
          <div className={o.pair}>
            {unitEdit ? null : (
              <label className={s.field}><span className={s.label}>{t("settingsOrg.unitKey")}</span>
                <input className={s.input} name="key" required maxLength={32} autoFocus data-testid="settings-org-unit-key" /></label>
            )}
            <label className={s.field}><span className={s.label}>{t("settingsOrg.unitName")}</span>
              <input className={s.input} name="name" required defaultValue={unitEdit?.name ?? ""} data-testid="settings-org-unit-name" /></label>
          </div>
          <div className={o.pair}>
            <label className={s.field}><span className={s.label}>{t("settingsOrg.unitKind")}</span>
              <select className={s.input} name="kind" defaultValue={unitEdit?.kind ?? "dept"}>{UNIT_KINDS.map((x) => <option key={x} value={x}>{t(KIND_LABEL[x])}</option>)}</select></label>
            <label className={s.field}><span className={s.label}>{t("settingsOrg.parentUnit")}</span>
              <select className={s.input} name="parentId" defaultValue={unitEdit ? unitEdit.parentId ?? "" : unit?.id ?? ""}>{unitOptions(unitEdit?.id ?? null)}</select></label>
          </div>
          <label className={s.field}><span className={s.label}>{t("settingsOrg.unitHeadcount")}</span>
            <input className={s.input} data-size="money" name="headcount" type="number" min={0} defaultValue={unitEdit?.headcount ?? 0} /></label>
          {errorLine}
        </div>
        <div className={s.drawerFoot} data-bottom-bar="">
          {unitEdit ? <button type="button" className={s.ghostDanger} onClick={() => setConfirm({ kind: "unit", unit: unitEdit })} data-testid="settings-org-unit-remove">{t("settingsOrg.deleteUnit")}</button> : <span />}
          <span className={s.dialogButtons}>
            <button type="button" className={s.soft} onClick={() => setUnitDrawer(null)}>{t("settingsOrg.cancel")}</button>
            <button type="submit" className={s.save} disabled={pending || demo} data-testid={unitEdit ? "settings-org-unit-save" : "settings-org-unit-add"}>{t("settingsOrg.save")}</button>
          </span>
        </div>
      </form>
    </div>
  );
}
