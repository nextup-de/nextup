"use client";
// Settings -> Approvals: the councils a rule can name, with their members, their secretary and when they meet.
import type { ReactNode } from "react";
import { useFormat, useT } from "@/i18n/client";
import { AddButton, ItemField, RoleSelect, type FieldErrors, type RoleOption } from "./ApprovalsField";
import { Card } from "./SettingsParts";
import type { CouncilRow, Rows } from "./useApprovalsForm";
import a from "./ApprovalsSettings.module.css";
import s from "./settings.module.css";

type Props = { councils: Rows<CouncilRow>; roles: RoleOption[]; errorOf: FieldErrors; foot: ReactNode };

export function ApprovalsCouncilsCard({ councils, roles, errorOf, foot }: Props) {
  const t = useT();
  return (
    <Card title={t("approvals.councils")}>
      {councils.rows.length === 0 ? <p className={a.empty}>–</p> : null}
      <ul className={a.list} data-testid="settings-approvals-councils">
        {councils.rows.map((council, i) => (
          <CouncilItem
            key={council.key} council={council} index={i} roles={roles} errorOf={errorOf}
            onChange={(change) => councils.patch(council.key, change)} onRemove={() => councils.remove(council.key)}
          />
        ))}
      </ul>
      <AddButton onAdd={councils.add} testId="settings-approvals-add-council" />
      {foot}
    </Card>
  );
}

type CouncilItemProps = {
  council: CouncilRow; index: number; roles: RoleOption[]; errorOf: FieldErrors;
  onChange: (change: Partial<CouncilRow>) => void; onRemove: () => void;
};

function CouncilItem({ council, index, roles, errorOf, onChange, onRemove }: CouncilItemProps) {
  const t = useT();
  const fmt = useFormat();
  /** The form name of a field, and how it shows that the last save refused it. */
  const field = (key: string) => {
    const name = `council.${index}.${key}`;
    const error = errorOf(name);
    return { name, error, invalid: Boolean(error) || undefined };
  };
  const name = field("name"), secretary = field("secretary"), every = field("every"), first = field("first");
  return (
    <li className={a.item} data-testid={`settings-approvals-council-${index}`}>
      <input type="hidden" name={field("id").name} value={council.id} />
      <ItemField label={t("approvals.councilName")} error={name.error}>
        <input
          className={s.input} name={name.name} maxLength={120} value={council.name} onChange={(e) => onChange({ name: e.target.value })}
          aria-invalid={name.invalid}
        />
      </ItemField>
      <ItemField label={t("approvals.councilSecretary")} error={secretary.error}>
        <RoleSelect
          name={secretary.name} roles={roles} empty={t("settingsOrg.pickRole")} error={secretary.error}
          value={council.secretary} onChange={(e) => onChange({ secretary: e.target.value })}
        />
      </ItemField>
      <ItemField label={t("approvals.councilEvery", { days: council.every || "…" })} error={every.error}>
        <input
          className={s.input} name={every.name} type="number" inputMode="numeric" min={5} max={60} value={council.every}
          onChange={(e) => onChange({ every: e.target.value })} aria-invalid={every.invalid}
        />
      </ItemField>
      <ItemField label={t("approvals.councilFirst")} error={first.error}>
        <input
          className={s.input} name={first.name} type="date" value={council.first} onChange={(e) => onChange({ first: e.target.value })}
          aria-invalid={first.invalid}
        />
      </ItemField>
      <ItemField label={t("approvals.councilMembers")} wide>
        <select
          className={`${s.input} ${a.members}`} name={field("members").name} multiple value={council.members}
          onChange={(e) => onChange({ members: [...e.target.selectedOptions].map((o) => o.value) })}
        >
          {roles.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
        </select>
      </ItemField>
      <div className={a.itemFoot}>
        <span className={a.meeting}>{council.next ? t("approvals.nextMeeting", { date: fmt.date(`${council.next}T12:00:00Z`, "day") }) : ""}</span>
        <button type="button" className={s.ghostDanger} onClick={onRemove}>{t("settingsCompany.remove")}</button>
      </div>
    </li>
  );
}
