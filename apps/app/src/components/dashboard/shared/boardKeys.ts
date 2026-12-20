// What the manager's Dashboard (DashboardBoard) names: its periods and menus, and the message keys of its stages,
// pay-offs, answers and trend series.
export type Kind = "30d" | "quarter" | "golive";
export type Menu = "unit" | "period" | null;

export const STATUS_KEY = {
  open: "metrics.stageOpen", discussion: "metrics.stageDiscussion", decided: "metrics.stageDecided",
  asked: "metrics.stageAsked", building: "metrics.stageBuilding", shipped: "metrics.stageShipped",
} as const;
export const PAY_KEY = { better: "metrics.payBetter", worse: "metrics.payWorse", same: "metrics.paySame", "not measured": "metrics.payMeasuring" } as const;
export const ANSWERS = [
  ["yes", "metrics.answersYes"], ["yesProject", "metrics.answersYesProject"], ["question", "metrics.answersQuestion"],
  ["handed", "metrics.answersHanded"], ["no", "metrics.answersNo"],
] as const;
export const SERIES = [["raised", "metrics.trendRaised"], ["answered", "metrics.trendAnswered"], ["onTime", "metrics.trendOnTime"]] as const;
