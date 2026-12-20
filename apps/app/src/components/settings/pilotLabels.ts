// Keys, tiles and number formatting of the pilot report. Pure.
import type { PilotMetricKey } from "@/features/metrics/types";
import type { useFormat } from "@/i18n/client";
import type { MessageKey } from "@/i18n";

export const pilotKey = (k: string) => `settingsPilotReport.${k}` as MessageKey;

export const TILES = ["casesPer10", "firstReasonedAnswer", "withinPromisePct", "participationPct"] as const satisfies readonly PilotMetricKey[];
export const TILE_LABEL = { casesPer10: "tileCases", firstReasonedAnswer: "tileFirstAnswer", withinPromisePct: "tileOnTime", participationPct: "tileUsing" } as const;
export const OTHER_LABEL: Record<string, string> = {
  deputyHandoverPct: "metricDeputyHandoverPct", shopFloorPct: "metricShopFloorPct", implementationPct: "metricImplementationPct",
  verifiedOutcomes: "metricVerifiedOutcomes", verifiedSavingsEur: "metricVerifiedSavingsEur", verifiedEnergyKwh: "metricVerifiedEnergyKwh",
  verifiedCo2Kg: "metricVerifiedCo2Kg", overrideRatePct: "metricOverrideRatePct", resubmissionAfterNoPct: "metricResubmissionAfterNoPct",
};

/** A number for the report, or "–" without one. */
export const pilotNum = (f: ReturnType<typeof useFormat>, n: number | null, suffix = "") => (n === null ? "–" : `${f.number(n)}${suffix}`);
