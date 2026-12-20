"use client";
// /settings/rules: promise and outcome days, the spend rule and the loop rules. One form in three
// cards; any Save sends all of it.
// State lives in useRulesForm; the larger cards are the Rules* files next to this one.
import type { RulesForm as Values } from "@/features/settings/company-forms";
import { useT } from "@/i18n/client";
import { RulesAnswerCard } from "./RulesAnswerCard";
import { RulesFlowCard } from "./RulesFlowCard";
import { RulesFoot } from "./RulesFoot";
import { Num } from "./RulesNum";
import { RulesSpendCard } from "./RulesSpendCard";
import { RulesStepsCard } from "./RulesStepsCard";
import { Card, Row } from "./SettingsParts";
import { useRulesForm } from "./useRulesForm";
import s from "./settings.module.css";

export function RulesForm({ slug, values, demo }: { slug: string; values: Values; demo?: boolean }) {
  const t = useT();
  const v = useRulesForm(demo);
  const { act, err } = v;
  const { rules, loop } = values;
  const days = t("settingsCompany.daysUnit");
  return (
    <form action={act} className={s.page} data-testid="settings-rules-form">
      <input type="hidden" name="slug" value={slug} />
      <Card title={t("settingsCompany.cardPromises")}>
        <Row id="promiseDays" label={t("settingsCompany.answerWithin")} wide help={t("settingsCompany.answerHelp")} error={err("promiseDays")}>
          <div className={s.inline}><Num id="promiseDays" tid="promise-days" value={rules.promiseDays} invalid={Boolean(err("promiseDays"))} /><span className={s.unit}>{t("settingsCompany.workingDaysUnit")}</span></div>
        </Row>
        <Row id="outcomeDays" label={t("settingsCompany.measureOutcome")} wide help={t("settingsCompany.outcomeHelp")} error={err("outcomeDays")}>
          <div className={s.inline}><Num id="outcomeDays" tid="outcome-days" value={rules.outcomeDays} invalid={Boolean(err("outcomeDays"))} /><span className={s.unit}>{days}</span></div>
        </Row>
        <RulesFoot v={v} />
      </Card>

      <RulesSpendCard v={v} rules={rules} />

      <RulesFlowCard v={v} loop={loop} />

      <RulesStepsCard v={v} initial={rules.steps} />

      <RulesAnswerCard v={v} rules={rules} />

      {/* Decision Q1.7: who a member's raise is preselected as. The member can change it per raise on the last look. */}
      <Card title={t("settingsCompany.cardPosting")}>
        <fieldset className={s.radioGroup}>
          <legend className={s.help}>{t("settingsCompany.postAsLegend")}</legend>
          <label className={s.radio}>
            <input type="radio" name="postAs" value="handle" defaultChecked={rules.postAs !== "name"} data-testid="settings-rules-post-handle" />
            {t("settingsCompany.postAsHandle")}
          </label>
          <label className={s.radio}>
            <input type="radio" name="postAs" value="name" defaultChecked={rules.postAs === "name"} data-testid="settings-rules-post-name" />
            {t("settingsCompany.postAsName")}
          </label>
        </fieldset>
        <p className={s.help}>{t("settingsCompany.postAsHelp")}</p>
        <RulesFoot v={v} last />
      </Card>
    </form>
  );
}
