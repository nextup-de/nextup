"use client";
import { useT } from "@/i18n/client";
import s from "./Setup.module.css";

/** One row of "Added so far". `depth` indents it; `onEdit` opens it in the drawer. */
export function AddedRow({ name, sub, side, depth = 0, onEdit, testId }: {
  name: React.ReactNode; sub?: string; side?: React.ReactNode; depth?: number; onEdit?: () => void; testId?: string;
}) {
  const t = useT();
  return (
    <li className={s.addedRow} style={depth ? { paddingLeft: depth * 16 } : undefined} data-testid={testId}>
      <span className={s.addedName}>
        <strong data-top={depth === 0 ? "" : undefined}>{name}</strong>
        {sub ? <span className={s.addedSub}>{sub}</span> : null}
      </span>
      <span className={s.addedSide}>
        {side}
        {onEdit ? <button type="button" className={s.textBtn} onClick={onEdit}>{t("settingsOrg.edit")}</button> : null}
      </span>
    </li>
  );
}
