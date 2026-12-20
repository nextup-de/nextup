"use client";
// State of the rules form: the save action's answer, the field errors and the status the last Save shows.
import { useActionState } from "react";
import { useT } from "@/i18n/client";
import { refusalOf } from "@/server/actions/result";
import { saveRulesAction, type SettingsFormState } from "@/server/actions/settings/company";

export type RulesState = ReturnType<typeof useRulesForm>;

export function useRulesForm(demo: boolean | undefined) {
  const t = useT();
  const [state, act, pending] = useActionState<SettingsFormState, FormData>(saveRulesAction, null);
  const bad = refusalOf(state);
  const err = (f: string) => (bad?.field === f ? t(bad.error) : undefined);
  const formError = bad && !bad.field ? t(bad.error) : undefined;
  const status = formError ?? (state?.ok ? t("settingsCompany.saved") : demo ? t("settingsCompany.demoData") : undefined);
  return { state, act, pending, err, formError, status, demo };
}
