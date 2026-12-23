"use client";
// The small pieces the cards of Settings -> Approvals share: a labelled field of a list item, a role select, a number of days.
import type { ComponentProps, ReactNode } from "react";
import { useT } from "@/i18n/client";
import { Row } from "./SettingsParts";
import a from "./ApprovalsSettings.module.css";
import s from "./settings.module.css";

export type RoleOption = { id: string; label: string };
/** The sentence for a field the last save refused, by the field's form name. */
export type FieldErrors = (name: string) => string | undefined;

export function ItemField({ label, error, wide, children }: { label: string; error?: string; wide?: boolean; children: ReactNode }) {
  return (
    <label className={wide ? `${a.field} ${a.wide}` : a.field}>
      <span className={a.fieldLabel}>{label}</span>
      {children}
      {error ? <span className={s.fieldError} role="alert">{error}</span> : null}
    </label>
  );
}

/** `empty`: what the first option says, for no role. */
export function RoleSelect({ roles, empty, error, ...select }: ComponentProps<"select"> & { roles: RoleOption[]; empty: string; error?: string }) {
  return (
    <select className={s.input} {...select} aria-invalid={Boolean(error) || undefined}>
      <option value="">{empty}</option>
      {roles.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
    </select>
  );
}

type DaysRowProps = { name: string; label: string; error?: string; max: number; days: number; testId: string };

export function DaysRow({ name, label, error, max, days, testId }: DaysRowProps) {
  const t = useT();
  return (
    <Row id={name} label={label} wide error={error}>
      <div className={s.inline}>
        <input
          className={s.input} data-size="num" id={name} name={name} type="number" inputMode="numeric" min={1} max={max}
          defaultValue={days} aria-invalid={Boolean(error) || undefined} data-testid={testId}
        />
        <span className={s.unit}>{t("settingsCompany.workingDaysUnit")}</span>
      </div>
    </Row>
  );
}

/** Under a list: one more item. */
export function AddButton({ onAdd, testId }: { onAdd: () => void; testId: string }) {
  const t = useT();
  return <button type="button" className={`${s.soft} ${a.add}`} onClick={onAdd} data-testid={testId}>{t("settingsCompany.add")}</button>;
}
