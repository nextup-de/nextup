// Stores what one brain call used (lib/db/ai-usage.ts reads it back), then checks the budget warning mail.
// Here and not in lib/db: the warning is a server notice (server/notify/ai-budget.ts), which reads the budget.
import { getDb } from "@/lib/db/client";
import { warnAiBudget } from "@/server/notify/ai-budget";

type AiCallInput = {
  purpose: string; model: string; tokensIn: number; tokensOut: number; latencyMs: number;
  /** When the call was made; default: when the row is written. */
  at?: Date;
};

/**
 * After a call is stored: the budget warning mail, if the month just reached a level (decision Q7.6). Never throws.
 */
async function warnAfterRecord(companyId: string): Promise<void> {
  try {
    await warnAiBudget(companyId);
  } catch (err) {
    console.warn("[ai-usage] budget warning not checked", err instanceof Error ? err.name : "failed");
  }
}

/**
 * Stores what one brain call used, then checks the budget warning. Never throws and never delays
 * the answer: neither is awaited, a failure is logged and nothing else changes for the caller.
 */
export function recordAiCall(companyId: string, call: AiCallInput): void {
  try {
    void getDb()
      .aiCall.create({ data: { companyId, purpose: call.purpose, model: call.model, tokensIn: call.tokensIn, tokensOut: call.tokensOut, latencyMs: call.latencyMs, ...(call.at ? { createdAt: call.at } : {}) } })
      .then(
        () => warnAfterRecord(companyId),
        (err: unknown) => console.error("[ai-usage] record failed", err instanceof Error ? err.name : "failed"),
      );
  } catch (err) {
    console.error("[ai-usage] record failed", err instanceof Error ? err.name : "failed");
  }
}
