// Labels of the support access settings. Pure.
import type { MessageKey } from "@/i18n";
import type { SupportLogView } from "./SupportAccess";

export const hoursKey = (h: number) => `settingsSupport.hours${h}` as MessageKey;
export const WHO: Record<SupportLogView["who"], MessageKey> = {
  admin: "settingsSupport.whoFormer",
  console: "settingsSupport.whoConsole",
  "break-glass": "settingsSupport.whoBreakGlass",
  support: "settingsSupport.whoSupport",
  system: "settingsSupport.whoSystem",
};
/** The id of the grant / extend form; its submit button sits in the drawer's foot. */
export const FORM = "support-form";
