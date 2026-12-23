"use client";
// Settings -> Approvals: who must approve a yes, per kind of idea or from a sum on, and how many days they have.
import type { ReactNode } from "react";
import { useT } from "@/i18n/client";
import { AddButton, DaysRow, ItemField, type FieldErrors, type RoleOption } from "./ApprovalsField";
import { Card } from "./SettingsParts";
import type { CouncilRow, RuleRow, Rows } from "./useApprovalsForm";
import a from "./ApprovalsSettings.module.css";
import s from "./settings.module.css";

type Options = {
  roles: RoleOption[];
  routes: { key: string; type: string }[];
  /** The councils as they stand in the form, the ones not saved yet included. */
  councils: CouncilRow[];
};
type Props = Options & { approvalDays: number; rules: Rows<RuleRow>; errorOf: FieldErrors; foot: ReactNode };

export function ApprovalsRulesCard({ approvalDays, rules, errorOf, foot, ...options }: Props) {
  const t = useT();
  return (
    <Card title={t("approvals.navApprovals")}>
      <DaysRow
        name="approvalDays" label={t("approvals.approvalDays")} error={errorOf("approvalDays")} max={30} days={approvalDays}
        testId="settings-approvals-days"
      />
      <h3 className={s.label}>{t("approvals.rules")}</h3>
      {rules.rows.length === 0 ? <p className={a.empty}>–</p> : null}
      <ul className={a.list} data-testid="settings-approvals-rules">
        {rules.rows.map((rule, i) => (
          <RuleItem
            key={rule.key} rule={rule} index={i} errorOf={errorOf} {...options}
            onChange={(change) => rules.patch(rule.key, change)} onRemove={() => rules.remove(rule.key)}
          />
        ))}
      </ul>
      <AddButton onAdd={rules.add} testId="settings-approvals-add-rule" />
      {foot}
    </Card>
  );
}

type RuleItemProps = Options & {
  rule: RuleRow; index: number; errorOf: FieldErrors;
  onChange: (change: Partial<RuleRow>) => void; onRemove: () => void;
};

function RuleItem({ rule, index, errorOf, roles, routes, councils, onChange, onRemove }: RuleItemProps) {
  const t = useT();
  const name = (field: string) => `rule.${index}.${field}`;
  const approverError = errorOf(name("approver"));
  const minEurError = errorOf(name("minEur"));
  return (
    <li className={a.item} data-testid={`settings-approvals-rule-${index}`}>
      <input type="hidden" name={name("id")} value={rule.id} />
      <ItemField label={t("approvals.ruleKind")} error={approverError}>
        <select
          className={s.input} name={name("approver")} value={rule.approver} onChange={(e) => onChange({ approver: e.target.value })}
          aria-invalid={Boolean(approverError) || undefined}
        >
          <option value="">{t("settingsOrg.pickRole")}</option>
          {roles.map((r) => <option key={r.id} value={`role:${r.id}`}>{t("approvals.stepRole", { role: r.label })}</option>)}
          {councils.map((c) => <option key={c.key} value={`council:${c.id}`}>{t("approvals.stepCouncil", { name: c.name || "…" })}</option>)}
        </select>
      </ItemField>
      <ItemField label={t("approvals.ruleRoute")}>
        <select className={s.input} name={name("route")} value={rule.route} onChange={(e) => onChange({ route: e.target.value })}>
          <option value="">{t("settingsOrg.routeNone")}</option>
          {routes.map((r) => <option key={r.key} value={r.key}>{r.type}</option>)}
        </select>
      </ItemField>
      <ItemField label={t("approvals.ruleMinEur")} error={minEurError}>
        <input
          className={s.input} name={name("minEur")} type="number" inputMode="numeric" min={0} value={rule.minEur}
          onChange={(e) => onChange({ minEur: e.target.value })} aria-invalid={Boolean(minEurError) || undefined}
        />
      </ItemField>
      <button type="button" className={s.ghostDanger} onClick={onRemove}>{t("settingsCompany.remove")}</button>
    </li>
  );
}
