// Message keys of the Data and privacy page. Pure.
import type { RetentionKind } from "@/features/privacy/retention";
import type { MessageKey } from "@/i18n";

export const msg = (k: string) => `settingsPrivacy.${k}` as MessageKey;
export const CONFIRM_KEY: Record<RetentionKind, string> = { assist_turns: "confirmAssist", idea_drafts: "confirmDrafts", closed_cases: "confirmCases" };
