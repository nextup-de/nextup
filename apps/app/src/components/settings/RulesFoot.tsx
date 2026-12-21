"use client";
// The foot of each rules card: Save sends the whole form; only the last card shows the status.
import { useT } from "@/i18n/client";
import { Foot } from "./SettingsParts";
import type { RulesState } from "./useRulesForm";
import s from "./settings.module.css";

export function RulesFoot({ v, last }: { v: RulesState; last?: boolean }) {
  const t = useT();
  const { status, formError, state, pending, demo } = v;
  return (
    <Foot status={last ? status : undefined} tone={formError ? "error" : undefined}
      statusTestId={last ? (formError ? "settings-rules-error" : state?.ok ? "settings-rules-saved" : undefined) : undefined}>
      <button className={s.save} type="submit" disabled={pending || demo} data-testid={last ? "settings-rules-save" : undefined}>
        {pending ? t("settingsCompany.saving") : t("settingsCompany.save")}
      </button>
    </Foot>
  );
}
