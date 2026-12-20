// Labels and time stamps of the webhooks settings. Pure.
import type { DeliveryView } from "@/features/api/webhook-form";
import type { MessageKey } from "@/i18n";

export const EVENT_LABEL: Record<string, MessageKey> = {
  "case.raised": "settingsWebhooks.event_case_raised",
  "case.handed": "settingsWebhooks.event_case_handed",
  "case.answered": "settingsWebhooks.event_case_answered",
  "case.decided": "settingsWebhooks.event_case_decided",
  "project.started": "settingsWebhooks.event_project_started",
  "project.done": "settingsWebhooks.event_project_done",
  "project.stopped": "settingsWebhooks.event_project_stopped",
};
export const STATUS_LABEL: Record<DeliveryView["status"], MessageKey> = {
  sent: "settingsWebhooks.statusSent", retrying: "settingsWebhooks.statusRetrying", failed: "settingsWebhooks.statusFailed",
  skipped: "settingsWebhooks.statusSkipped", waiting: "settingsWebhooks.statusWaiting",
};
export const hhmm = (iso: string) => iso.slice(11, 16);
export const stamp = (iso: string) => iso.slice(0, 16).replace("T", " ");
/** The id of the drawer's form; the drawer's Save button sits in its foot, outside the form. */
export const FORM = "webhook-form";
