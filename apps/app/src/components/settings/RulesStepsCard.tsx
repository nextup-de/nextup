"use client";
// Rules card: which steps of the loop are on.
import { useState } from "react";
import type { RulesForm as Values } from "@/features/settings/company-forms";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n";
import { RulesFoot } from "./RulesFoot";
import { Card } from "./SettingsParts";
import type { RulesState } from "./useRulesForm";
import s from "./settings.module.css";

const STEPS = ["discussion", "projects", "measure", "recognition"] as const;

export function RulesStepsCard({ v, initial }: { v: RulesState; initial: Values["rules"]["steps"] }) {
  const t = useT();
  const [steps, setSteps] = useState(initial);
  return (
    <Card title={t("settingsCompany.cardSteps")}>
      {STEPS.map((k) => (
        <label key={k} className={s.switch}>
          <input type="checkbox" role="switch" name={`step${k[0].toUpperCase()}${k.slice(1)}`} checked={steps[k]}
            onChange={(e) => setSteps({ ...steps, [k]: e.target.checked })} data-testid={`settings-rules-step-${k}`} />
          {t(`settingsCompany.step${k[0].toUpperCase()}${k.slice(1)}` as MessageKey)}
        </label>
      ))}
      <RulesFoot v={v} />
    </Card>
  );
}
