"use client";
// Rules card: the answer promise (deadline handover, escalation, project start, the reasoned no, appeal and
// question days, the overload thresholds and the blocked-step days).
import { useState } from "react";
import type { RulesForm as Values } from "@/features/settings/company-forms";
import { LOOP_DEFAULTS, overloadAtOf } from "@/features/loop/rules";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n";
import { RulesFoot } from "./RulesFoot";
import { Num } from "./RulesNum";
import { Card, Row } from "./SettingsParts";
import type { RulesState } from "./useRulesForm";
import s from "./settings.module.css";

export function RulesAnswerCard({ v, rules }: { v: RulesState; rules: Values["rules"] }) {
  const t = useT();
  const { err } = v;
  const [handover, setHandover] = useState(rules.deadlineHandover);
  const overload = overloadAtOf(rules);
  return (
    <Card title={t("settingsCompany.cardAnswerPromise")}>
      <label className={s.switch}>
        <input type="checkbox" role="switch" name="deadlineHandover" checked={handover}
          onChange={(e) => setHandover(e.target.checked)} data-testid="settings-rules-deadline-handover" />
        {t("settingsCompany.deadlineHandover")}
      </label>
      <p className={s.help}>{t("settingsCompany.deadlineHandoverHelp")}</p>
      <Row id="escalationDays" label={t("settingsCompany.escalateAfter")} wide help={t("settingsCompany.escalateHelp")} error={err("escalationDays")}>
        <div className={s.inline}><Num id="escalationDays" tid="escalation-days" value={rules.escalationDays ?? LOOP_DEFAULTS.escalationDays} invalid={Boolean(err("escalationDays"))} /><span className={s.unit}>{t("settingsCompany.workingDaysUnit")}</span></div>
      </Row>
      <Row id="projectStartDays" label={t("settingsCompany.projectStartDays")} wide help={t("settingsCompany.projectStartHelp")} error={err("projectStartDays")}>
        <div className={s.inline}><Num id="projectStartDays" tid="project-start-days" value={rules.projectStartDays ?? LOOP_DEFAULTS.projectStartDays} invalid={Boolean(err("projectStartDays"))} /><span className={s.unit}>{t("settingsCompany.workingDaysUnit")}</span></div>
      </Row>
      {/* The reasoned no (plan NOR, D23). */}
      <Row id="noReasonMin" label={t("settingsCompany.noReasonMin")} wide help={t("settingsCompany.noReasonMinHelp")} error={err("noReasonMin")}>
        <div className={s.inline}><Num id="noReasonMin" tid="no-reason-min" value={rules.noReasonMin ?? LOOP_DEFAULTS.noReasonMin} invalid={Boolean(err("noReasonMin"))} /><span className={s.unit}>{t("settingsCompany.charactersUnit")}</span></div>
      </Row>
      <Row id="appealDays" label={t("settingsCompany.appealDays")} wide help={t("settingsCompany.appealDaysHelp")} error={err("appealDays")}>
        <div className={s.inline}><Num id="appealDays" tid="appeal-days" value={rules.appealDays ?? LOOP_DEFAULTS.appealDays} invalid={Boolean(err("appealDays"))} /><span className={s.unit}>{t("settingsCompany.workingDaysUnit")}</span></div>
      </Row>
      <Row id="questionDays" label={t("settingsCompany.questionDays")} wide help={t("settingsCompany.questionDaysHelp")} error={err("questionDays")}>
        <div className={s.inline}><Num id="questionDays" tid="question-days" value={rules.questionDays ?? LOOP_DEFAULTS.questionDays} invalid={Boolean(err("questionDays"))} /><span className={s.unit}>{t("settingsCompany.workingDaysUnit")}</span></div>
      </Row>
      {/* Plan REM (Q6.2): the thresholds of a busy desk (OVL D17) and the days a blocked step may stand (MOV). */}
      <Row id="overloadTriage" label={t("settingsCompany.overloadAt")} wide help={t("settingsCompany.overloadAtHelp")} error={err("overloadAt")}>
        <div className={s.inline}>
          {([["overloadTriage", "triage", "triage"], ["overloadUp", "up", "up"], ["overloadOverflow", "overflow", "overflow"], ["overloadLate", "late", "late"]] as const).map(([id, key, tid]) => (
            <span key={id} className={s.inline}>
              <Num id={id} tid={`overload-${tid}`} value={overload[key]} label={t(`settingsCompany.${id}` as MessageKey)} invalid={Boolean(err("overloadAt"))} />
              <span className={s.unit}>{t(`settingsCompany.${id}` as MessageKey)}</span>
            </span>
          ))}
        </div>
      </Row>
      <Row id="blockedDays" label={t("settingsCompany.blockedDays")} wide help={t("settingsCompany.blockedDaysHelp")} error={err("blockedDays")}>
        <div className={s.inline}><Num id="blockedDays" tid="blocked-days" value={rules.blockedDays ?? LOOP_DEFAULTS.blockedDays} invalid={Boolean(err("blockedDays"))} /><span className={s.unit}>{t("settingsCompany.workingDaysUnit")}</span></div>
      </Row>
      <RulesFoot v={v} />
    </Card>
  );
}
