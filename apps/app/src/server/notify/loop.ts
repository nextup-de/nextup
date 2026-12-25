// The notification loop: plan the new events into the outbox, then deliver what is due, every
// NOTIFY_INTERVAL_MS (default 30000). Started from instrumentation.ts; idempotent (dev reloads this module);
// a no-op without a database. Follows server/jira-sync.ts. Not a "use server" module.
import { hasDatabase } from "@/lib/db/client";
import { deliverOnce } from "./deliver";
import { dispatchOnce } from "./dispatch";
import { runDigests } from "./digest";
import { runPilotReports } from "./pilot-report";
import { startLoop } from "@/server/loop";
import { intervalOf } from "@/lib/utils/interval";

const intervalMs = () => intervalOf(process.env.NOTIFY_INTERVAL_MS, 30_000, 100);

/** One round: plan, then deliver. Never throws. */
async function notifyRound(now: Date = new Date()): Promise<void> {
  try {
    await dispatchOnce(now);
    await runDigests(now).catch((e) => console.warn(`[notify] digests: ${e instanceof Error ? e.message : String(e)}`));
    await runPilotReports(now).catch((e) => console.warn(`[notify] pilot reports: ${e instanceof Error ? e.message : String(e)}`));
    await deliverOnce(now);
  } catch (e) {
    console.warn(`[notify] round: ${e instanceof Error ? e.message : String(e)}`);
  }
}

export function startNotify(): void {
  if (!hasDatabase()) return;
  startLoop({ key: "__nextupNotify", everyMs: intervalMs(), round: () => notifyRound() });
}
