// The lease a scheduler holds on one company's clock, so two runners never tick it at once.
import { getDb } from "./client";
import { claimCompanyLease, releaseCompanyLease } from "./lease";

const MAX_ERROR = 500;

/** Take the company's clock lease. True only for the one run that got it. */
export async function claimClockLease(companyId: string, ms: number, now = new Date()): Promise<boolean> {
  return claimCompanyLease(getDb().clockLease, companyId, ms, now);
}

/** Give the lease back at the end of a run. */
export async function releaseClockLease(companyId: string): Promise<void> {
  await releaseCompanyLease(getDb().clockLease, companyId);
}

/** What a finished run records: a good one sets lastOkAt and clears lastError, a failed one says why. */
export async function recordClockRun(companyId: string, r: { error?: string } = {}, now = new Date()): Promise<void> {
  const data = r.error !== undefined
    ? { lastRunAt: now, lastError: r.error.slice(0, MAX_ERROR) || "failed" }
    : { lastRunAt: now, lastOkAt: now, lastError: null };
  await getDb().clockLease.updateMany({ where: { companyId }, data });
}
