// Marks and stage names of the go-live settings. Pure.
import type { GoLiveCheck } from "@/features/pilot/go-live";
import type { MessageKey } from "@/i18n";

export const MARK: Record<GoLiveCheck["state"], string> = { done: "✓", needs: "▲", unknown: "✕", unset: "–" };
export const STAGE_LABEL: Record<string, MessageKey> = {
  demo: "settingsCompany.stageDemo", sandbox: "settingsGoLive.stageSandbox", pilot: "settingsGoLive.stagePilot", live: "settingsGoLive.stageLive",
};
