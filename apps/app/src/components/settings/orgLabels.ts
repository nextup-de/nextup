// Small pure helpers of the org editor: the unit kind's label and the form-value readers.
import { UNIT_KINDS } from "@/features/org-edit";
import type { MessageKey } from "@/i18n";

export const KIND_LABEL: Record<(typeof UNIT_KINDS)[number], MessageKey> = {
  board: "settingsOrg.unitKindBoard", dept: "settingsOrg.unitKindDept", team: "settingsOrg.unitKindTeam",
};
export const kindLabel = (kind: string): MessageKey => KIND_LABEL[kind as (typeof UNIT_KINDS)[number]] ?? "settingsOrg.unitKindDept";

export const orNull = (v: string) => (v === "" ? null : v);
export const whole = (v: string) => (v === "" ? 0 : Number(v));
