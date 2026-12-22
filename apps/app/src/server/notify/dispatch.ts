// The dispatcher: turn each new event of a company's log into outbox rows.
//
// Per company, under the NotifyCursor lease (one runner at a time, also across processes): read the events behind
// the cursor in seq order, plan each (features/notify/plan.ts), write the drafts and move the cursor in one
// transaction. A crash re-plans from the old cursor and the unique key (companyId, key) stops a second row:
// at least once, never lost, never twice for one key. A company's first run starts its cursor at its newest
// event, so history sends nothing. Never throws: a company that fails records why on its cursor.
//
// Not a "use server" module.
import type { Prisma } from "@prisma/client";
import type { CaseEvent } from "@/features/cases/events";
import { logFromRows } from "@/features/cases/persist";
import { relabelRows } from "@/lib/db/pseudonymise";
import { reduce } from "@/features/cases/reducer";
import { planNotices, type PlanCtx, type PlanPerson } from "@/features/notify/plan";
import { DEFAULT_LOCALE, resolveRecipientLocale } from "@/i18n";
import { loadCalendar } from "@/lib/db/calendar";
import { companySeed } from "@/lib/db/companies";
import { getDb } from "@/lib/db/client";
import { dateOfCompanyDay, companyDay } from "@/lib/db/events";
import { getIntegration } from "@/lib/db/integrations";
import { prefsOf } from "@/lib/db/notify-prefs";
import { byId, readAll } from "@/lib/db/paged";
import { teamsUserIds } from "@/lib/db/teams";
import { TEAMS_SYSTEM, teamsApp } from "@/features/teams/config";
import { companyBaseUrl } from "@/server/case-notice";
import { LIFE_SOURCE } from "@/features/demo/life/plan";

/** A run that dies without releasing loses its lease after this. */
const LEASE_MS = 5 * 60_000;
/** Events planned per company and run; the rest waits for the next run. */
export const PLAN_BATCH = 200;
const MAX_ERROR = 500;

export type DispatchCount = { companies: number; events: number; rows: number; skipped: number };

/** The cursor row for a company, created at its newest event the first time (no notices for history). */
async function ensureCursor(companyId: string): Promise<void> {
  const db = getDb();
  if (await db.notifyCursor.findUnique({ where: { companyId }, select: { companyId: true } })) return;
  const newest = await db.caseEvent.aggregate({ where: { companyId }, _max: { seq: true } });
  await db.notifyCursor.createMany({ data: [{ companyId, seq: newest._max.seq ?? 0 }], skipDuplicates: true });
}

async function claim(companyId: string, now: Date): Promise<boolean> {
  const r = await getDb().notifyCursor.updateMany({
    where: { companyId, OR: [{ leaseUntil: null }, { leaseUntil: { lt: now } }] },
    data: { leaseUntil: new Date(now.getTime() + LEASE_MS), lastRunAt: now },
  });
  return r.count === 1;
}

/** One company's run, lease already held. Returns what it planned. */
async function planCompany(company: { id: string; slug: string; stage: string; demoDay: number; seedJson: unknown; entraTenantId: string | null }, now: Date): Promise<{ events: number; rows: number }> {
  const db = getDb();
  const cursor = await db.notifyCursor.findUniqueOrThrow({ where: { companyId: company.id }, select: { seq: true } });
  // This run plans the first PLAN_BATCH events after the cursor. Most runs find none: then the log is not read at all.
  // Otherwise only the log up to the last of them is read: every event is planned against the state of the log up
  // to itself (below), and relabelRows changes each row on its own, so later rows never change what is planned.
  const batch = await db.caseEvent.findMany({
    where: { companyId: company.id, seq: { gt: cursor.seq } },
    orderBy: { seq: "asc" },
    take: PLAN_BATCH,
    select: { seq: true },
  });
  if (batch.length === 0) return { events: 0, rows: 0 };
  const rows = await readAll((page) => db.caseEvent.findMany({
    where: { companyId: company.id, seq: { lte: batch[batch.length - 1].seq } },
    orderBy: { seq: "asc" },
    select: { id: true, seq: true, day: true, ts: true, type: true, actor: true, actorUserId: true, targetId: true, payload: true, source: true },
    ...page,
  }), byId);
  const firstNew = rows.findIndex((r) => r.seq > cursor.seq);
  if (firstNew === -1) return { events: 0, rows: 0 };
  const upto = Math.min(rows.length, firstNew + PLAN_BATCH);

  // Teams works for the company: the app is set up, the switch is on, the tenant is known.
  const integration = teamsApp() ? await getIntegration(company.id, TEAMS_SYSTEM) : null;
  const teamsOn = !!integration?.on && !!company.entraTenantId;
  const teamsIds = teamsOn ? await teamsUserIds(company.id) : new Set<string>();

  const [users, config, subs] = await Promise.all([
    // a leaver gets no notice
    readAll((page) => db.user.findMany({ where: { companyId: company.id, active: true }, select: { id: true, name: true, email: true, handle: true, role: true, locale: true }, orderBy: { id: "asc" }, ...page }), byId),
    db.companyConfig.findUnique({ where: { companyId: company.id }, select: { notifications: true, n8n: true, noticeChannels: true, defaultLocale: true } }),
    // small table: the company's webhooks
    db.webhookSubscription.findMany({ where: { companyId: company.id }, select: { id: true, events: true, on: true } }),
  ]);
  const people: PlanPerson[] = users.map((u) => {
    const email = u.email.trim() || null;
    const locale = email ? resolveRecipientLocale({ userLocale: u.locale, companyLocale: config?.defaultLocale }) : DEFAULT_LOCALE;
    return { id: u.id, email, locale, name: u.name, handle: u.handle, teams: teamsIds.has(u.id), manager: u.role === "manager" };
  });
  const ctx = {
    companyId: company.id,
    people,
    prefs: await prefsOf(company.id, users.map((u) => u.id)),
    company: { stage: company.stage, notifications: config?.notifications ?? false, n8n: config?.n8n ?? false },
    subscriptions: subs,
    baseUrl: companyBaseUrl(company.slug),
    teamsOn,
    noticeChannels: config?.noticeChannels,
    dateOfDay: (n: number) => dateOfCompanyDay(company, calendar, n),
  };

  const seed = await companySeed(company);
  const calendar = await loadCalendar(company.id);
  const day = companyDay(company, calendar, now);
  const drafts: (Prisma.OutboxMessageCreateManyInput)[] = [];
  const named = await relabelRows(company.id, rows);
  let failure: string | null = null;
  for (let i = firstNew; i < upto; i++) {
    const log = logFromRows(named.slice(0, i + 1), day);
    const ev: CaseEvent = log.events[i];
    // Musterwerk's simulated day (server/scheduler/life.ts) stays inside the app: the in-app copy only, no mail, no Teams.
    const inAppOnly = rows[i].source === LIFE_SOURCE;
    try {
      const planCtx: PlanCtx = { ...ctx, state: reduce(seed, log) };
      // The in-app copy never leaves: written as sent, now.
      for (const d of planNotices(ev, planCtx)) if (!inAppOnly || d.channel === "inapp") drafts.push({ ...d, companyId: company.id, ...(d.status === "sent" ? { sentAt: now } : {}) });
    } catch (e) {
      // One event that cannot be planned must not hold back the company's other notices.
      failure = `${ev.type} ${ev.id}: ${e instanceof Error ? e.message : String(e)}`;
      console.warn(`[notify] ${company.slug}: could not plan ${failure}`);
    }
  }

  const last = rows[upto - 1].seq;
  const written = await db.$transaction(async (tx) => {
    const r = drafts.length ? await tx.outboxMessage.createMany({ data: drafts, skipDuplicates: true }) : { count: 0 };
    await tx.notifyCursor.update({ where: { companyId: company.id }, data: { seq: last, lastError: failure?.slice(0, MAX_ERROR) ?? null } });
    return r.count;
  });
  return { events: upto - firstNew, rows: written };
}

/** One pass over every company. */
export async function dispatchOnce(now: Date = new Date()): Promise<DispatchCount> {
  const count: DispatchCount = { companies: 0, events: 0, rows: 0, skipped: 0 };
  const db = getDb();
  // small table: the companies of one stack
  const companies = await db.company.findMany({ select: { id: true, slug: true, stage: true, demoDay: true, seedJson: true, entraTenantId: true }, orderBy: { id: "asc" } });
  for (const company of companies) {
    try {
      await ensureCursor(company.id);
      if (!(await claim(company.id, now))) {
        count.skipped++;
        continue;
      }
      try {
        const r = await planCompany(company, now);
        count.companies++;
        count.events += r.events;
        count.rows += r.rows;
      } catch (e) {
        const why = e instanceof Error ? e.message : String(e);
        console.warn(`[notify] ${company.slug}: ${why}`);
        // sequential: the company's own lease row, held by this run
        await db.notifyCursor.updateMany({ where: { companyId: company.id }, data: { lastError: why.slice(0, MAX_ERROR) || "failed" } });
      } finally {
        // sequential: the company's own lease row, held by this run
        await db.notifyCursor.updateMany({ where: { companyId: company.id }, data: { leaseUntil: null } }).catch(() => undefined);
      }
    } catch (e) {
      console.warn(`[notify] ${company.slug}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return count;
}
