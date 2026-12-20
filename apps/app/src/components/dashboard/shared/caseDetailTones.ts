// The chips of a case's page: which message names each status, and the soft tint of a status or reason chip.
import type { MessageKey } from "@/i18n";
import type { Tone } from "@/components/dashboard/shared/primitives";

export const STATUS_LABEL = { open: "dashboard.statusSent", discussion: "dashboard.statusInDiscussion", asked: "dashboard.statusQuestion", decided: "dashboard.statusDecided", building: "dashboard.statusBuilding", shipped: "dashboard.statusShipped", withdrawn: "dashboard.statusWithdrawn", merged: "caseSee.statusMerged", approval: "approvals.waitsForApproval" } as const satisfies Record<string, MessageKey>;

// The status and reason chips in soft tints: a case that waits is amber, a result is green, the rest stays grey.
export const CHIP_TONE: Record<Tone, "amber" | "green" | "grey"> = { accent: "amber", ink: "green", ok: "green", grey: "grey", soft: "grey", ghost: "grey", none: "grey", purple: "grey" };
