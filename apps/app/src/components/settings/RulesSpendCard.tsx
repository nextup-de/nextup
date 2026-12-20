"use client";
// Rules card: the spend rule (switch, amount, words) and the hour cost.
import { useState } from "react";
import type { RulesForm as Values } from "@/features/settings/company-forms";
import { useT } from "@/i18n/client";
import { RulesFoot } from "./RulesFoot";
import { Num } from "./RulesNum";
import { Card, Row } from "./SettingsParts";
import type { RulesState } from "./useRulesForm";
import s from "./settings.module.css";

export function RulesSpendCard({ v, rules }: { v: RulesState; rules: Values["rules"] }) {
  const t = useT();
  const { err } = v;
  const [spendOn, setSpendOn] = useState(rules.spend !== null);
  return (
    <Card title={t("settingsCompany.cardSpend")}>
      <label className={s.switch}>
        <input type="checkbox" role="switch" checked={spendOn} onChange={(e) => setSpendOn(e.target.checked)} data-testid="settings-rules-spend-on" />
        {t("settingsCompany.spendSwitch")}
      </label>
      {spendOn ? (
        <>
          <Row id="spendLimitEur" label={t("settingsCompany.spendAmount")} wide error={err("spendLimitEur")}>
            <div className={s.inline}><Num id="spendLimitEur" tid="spend-limit" size="money" value={rules.spend?.limitEur ?? ""} invalid={Boolean(err("spendLimitEur"))} /><span className={s.unit}>€</span></div>
          </Row>
          <Row id="spendText" label={t("settingsCompany.spendWords")} wide help={t("settingsCompany.spendHelp")} error={err("spendText")}>
            <input className={s.input} id="spendText" name="spendText" defaultValue={rules.spend?.text ?? ""} aria-invalid={Boolean(err("spendText")) || undefined} data-testid="settings-rules-spend-text" />
          </Row>
        </>
      ) : null}
      <Row id="hourCostEur" label={t("settingsCompany.hourCost")} wide help={t("settingsCompany.hourCostHelp")} error={err("hourCostEur")}>
        <div className={s.inline}><Num id="hourCostEur" tid="hour-cost" size="money" value={rules.hourCostEur ?? ""} invalid={Boolean(err("hourCostEur"))} /><span className={s.unit}>€</span></div>
      </Row>
      <RulesFoot v={v} />
    </Card>
  );
}
