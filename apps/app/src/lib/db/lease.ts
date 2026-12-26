// A lease: one runner at a time on a company's work, also across processes. It is two columns on a row of the work's own table,
// taken with one conditional UPDATE, so of two runners asking at once one wins. A runner that dies loses it when it runs out.
//
// ClockLease, DirectoryRun, AuditExportRun and RetentionRun have one row per company, created on first use: claimCompanyLease.
// NotifyCursor's row starts at the company's newest event, so its owner makes it first: takeCompanyLease. Integration has a
// row per system and CompanyContextRun counts its attempts: they write their own UPDATE from leaseFree and leaseUntil.

/** The condition on a row that nobody holds, or whose holder ran out of time. */
export const leaseFree = (now: Date) => ({ OR: [{ leaseUntil: null }, { leaseUntil: { lt: now } }] });

/** When a lease of `ms` taken now runs out. */
export const leaseUntil = (now: Date, ms: number): Date => new Date(now.getTime() + ms);

type CompanyRow = { companyId: string };

/** What the helpers need of a Prisma table with one lease row per company. */
export type LeaseTable = {
  createMany(args: { data: CompanyRow[]; skipDuplicates: true }): PromiseLike<unknown>;
  updateMany(args: {
    where: CompanyRow & Partial<ReturnType<typeof leaseFree>>;
    data: { leaseUntil: Date | null; lastRunAt?: Date };
  }): PromiseLike<{ count: number }>;
};

/** Take the lease on the company's row for `ms`. True only for the one run that got it; false without a row. */
export async function takeCompanyLease(table: Pick<LeaseTable, "updateMany">, companyId: string, ms: number, now: Date): Promise<boolean> {
  const r = await table.updateMany({ where: { companyId, ...leaseFree(now) }, data: { leaseUntil: leaseUntil(now, ms), lastRunAt: now } });
  return r.count === 1;
}

/** The same for a table whose row is created on first use. */
export async function claimCompanyLease(table: LeaseTable, companyId: string, ms: number, now: Date): Promise<boolean> {
  await table.createMany({ data: [{ companyId }], skipDuplicates: true });
  return takeCompanyLease(table, companyId, ms, now);
}

/** Give the lease back at the end of a run. */
export async function releaseCompanyLease(table: LeaseTable, companyId: string): Promise<void> {
  await table.updateMany({ where: { companyId }, data: { leaseUntil: null } });
}
