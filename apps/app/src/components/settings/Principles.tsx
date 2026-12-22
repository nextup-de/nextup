"use client";
// The company form's principles.
import { useT } from "@/i18n/client";
import { ChipField } from "./ChipField";

/** Principles as chips; the form still sends them one per line. */
export function Principles({ initial, invalid }: { initial: string[]; invalid: boolean }) {
  const t = useT();
  return (
    <ChipField name="principles" initial={initial} label={t("settingsCompany.newPrinciple")} addText={t("settingsCompany.addPrinciple")}
      placeholder={t("settingsCompany.newPrinciple")} invalid={invalid} testIds={{ value: "settings-company-principles", add: "settings-company-principle-add" }} />
  );
}
