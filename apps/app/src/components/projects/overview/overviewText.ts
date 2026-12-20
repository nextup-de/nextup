// The Overview list's short texts built from an item's facts: its stage, and the one meta line a phone shows.
import type { OverviewItem } from "@/features/overview/items";
import type { T } from "@/i18n";

export const stageText = (i: OverviewItem, t: T): string => {
  if (i.stage.kind === "desk") return i.stage.role ?? t("projects.ovNoDesk");
  const word = t(("projects.status_" + i.stage.status) as "projects.status_running");
  return i.stage.total > 0 && i.stage.status !== "planning" && i.stage.status !== "recognised" ? word + " " + i.stage.done + "/" + i.stage.total : word;
};

export const phoneMeta = (i: OverviewItem, t: T) =>
  [stageText(i, t), i.desk.you ? t("projects.ovYou") : i.desk.name].filter(Boolean).join(" · ");
