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
import { emptyLog, type CaseEvent, type EventPayload } from "@/features/cases/events";
import { logFromRows, type EventRow } from "@/features/cases/persist";
import type { Seed } from "@/features/company/types";
import { relabelRows } from "@/lib/db/pseudonymise";
import { reduce, type State } from "@/features/cases/reducer";
import { OVERLOAD_LOOP_TYPES } from "@/features/notify/areas/overload";
import { planNotices, type PlanCtx, type PlanPerson } from "@/features/notify/plan";
import { DEFAULT_LOCALE, resolveRecipientLocale } from "@/i18n";
import { loadCalendar } from "@/lib/db/calendar";
import { companySeed } from "@/lib/db/companies";
import { getDb } from "@/lib/db/client";
import { dateOfCompanyDay, companyDay } from "@/lib/db/events";
import { getIntegration } from "@/lib/db/integrations";
import { releaseCompanyLease, takeCompanyLease } from "@/lib/db/lease";
import { EVENT_SELECT, namedProject, walkLog, yesProject } from "@/lib/db/log-walk";
import { prefsOf } from "@/lib/db/notify-prefs";
import { byId, readAll } from "@/lib/db/paged";
import { projectNumbers } from "@/lib/db/project-numbers";
import { teamsUserIds } from "@/lib/db/teams";
import { TEAMS_SYSTEM, teamsApp } from "@/features/teams/config";
import { companyBaseUrl } from "@/server/case-notice";
import { LIFE_SOURCE } from "@/lib/utils/life-source";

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

/** The notices of a desk's load count the open work of every desk. */
const ASKS_ABOUT_ALL: ReadonlySet<string> = new Set(OVERLOAD_LOOP_TYPES);
/** The case a merge closed into: its raiser hears it too. */
const mergedInto = (r: EventRow): string | null => (r.type === "case.merged" ? (r.payload as EventPayload | null)?.into ?? null : null);

/**
 * The part of the log the notices of these new events are planned from, up to the last of them: the events that decide their targets
 * (walkLog), or the whole log when one of them asks about all of it. Every event is planned against the state of the log up to itself
 * (planCompany), and relabelRows changes each row on its own, so later rows never change what is planned.
 * tests/db/notify-part.test.ts compares with the whole log.
 */
async function logOfBatch(companyId: string, seed: Seed, batch: readonly EventRow[]): Promise<EventRow[]> {
  const db = getDb();
  const last = batch[batch.length - 1].seq;
  if (batch.some((r) => ASKS_ABOUT_ALL.has(r.type))) {
    return readAll((page) => db.caseEvent.findMany({ where: { companyId, seq: { lte: last } }, orderBy: { seq: "asc" }, select: EVENT_SELECT, ...page }), byId);
  }
  const named = batch.flatMap((r) => [r.targetId, namedProject(r), mergedInto(r)]);
  return (await walkLog(db, companyId, seed, named)).filter((r) => r.seq <= last);
}

/** Gives the projects of a state from this part of the log the numbers they have in all of it: the notices name them (P-14). */
async function numbersFor(companyId: string, seed: Seed, part: readonly EventRow[]): Promise<(state: State) => State> {
  const seeded = reduce(seed, emptyLog()).projects.map((p) => p.id);
  if (seeded.length === 0 && !part.some((r) => yesProject(r) !== null)) return (state) => state;
  const numbers = await projectNumbers(companyId, seeded);
  return (state) => ({ ...state, projects: state.projects.map((p) => ({ ...p, number: numbers.get(p.id) ?? p.number })) });
}

/** One company's run, lease already held. Returns what it planned. */
async function planCompany(company: { id: string; slug: string; stage: string; demoDay: number; seedJson: unknown; entraTenantId: string | null }, now: Date): Promise<{ events: number; rows: number }> {
  const db = getDb();
  const cursor = await db.notifyCursor.findUniqueOrThrow({ where: { companyId: company.id }, select: { seq: true } });
  // This run plans the first PLAN_BATCH events after the cursor. Most runs find none: then the log is not read at all.
  const batch: EventRow[] = await db.caseEvent.findMany({
    where: { companyId: company.id, seq: { gt: cursor.seq } },
    orderBy: { seq: "asc" },
    take: PLAN_BATCH,
    select: EVENT_SELECT,
  });
  if (batch.length === 0) return { events: 0, rows: 0 };
  const last = batch[batch.length - 1].seq;
  const seed = await companySeed(company);
  const rows = await logOfBatch(company.id, seed, batch);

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

  const calendar = await loadCalendar(company.id);
  const day = companyDay(company, calendar, now);
  const drafts: (Prisma.OutboxMessageCreateManyInput)[] = [];
  const log = logFromRows(await relabelRows(company.id, rows), day);
  const numbered = await numbersFor(company.id, seed, rows);
  let failure: string | null = null;
  const planned = new Set(batch.map((r) => r.id));
  for (let i = 0; i < rows.length; i++) {
    if (!planned.has(rows[i].id)) continue;
    const ev: CaseEvent = log.events[i];
    // Musterwerk's simulated day (server/scheduler/life.ts) stays inside the app: the in-app copy only, no mail, no Teams.
    const inAppOnly = rows[i].source === LIFE_SOURCE;
    try {
      const planCtx: PlanCtx = { ...ctx, state: numbered(reduce(seed, { ...log, events: log.events.slice(0, i + 1) })) };
      // The in-app copy never leaves: written as sent, now.
      for (const d of planNotices(ev, planCtx)) if (!inAppOnly || d.channel === "inapp") drafts.push({ ...d, companyId: company.id, ...(d.status === "sent" ? { sentAt: now } : {}) });
    } catch (e) {
      // One event that cannot be planned must not hold back the company's other notices.
      failure = `${ev.type} ${ev.id}: ${e instanceof Error ? e.message : String(e)}`;
      console.warn(`[notify] ${company.slug}: could not plan ${failure}`);
    }
  }

  const written = await db.$transaction(async (tx) => {
    const r = drafts.length ? await tx.outboxMessage.createMany({ data: drafts, skipDuplicates: true }) : { count: 0 };
    await tx.notifyCursor.update({ where: { companyId: company.id }, data: { seq: last, lastError: failure?.slice(0, MAX_ERROR) ?? null } });
    return r.count;
  });
  return { events: batch.length, rows: written };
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
      if (!(await takeCompanyLease(db.notifyCursor, company.id, LEASE_MS, now))) {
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
        await releaseCompanyLease(db.notifyCursor, company.id).catch(() => undefined);
      }
    } catch (e) {
      console.warn(`[notify] ${company.slug}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return count;
}
