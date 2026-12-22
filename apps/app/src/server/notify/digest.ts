// The daily digest runner (INB): on each working day of a company's calendar, from 07:00
// Europe/Berlin, every active person who switched the digest on and has something in their inbox gets the digest on
// the channels the company's rule for the digest group chose (Teams else mail, mail, or both; +mail:digest adds mail),
// and one in-app copy. This runner enqueues directly, so it applies the rule itself. Keys are digest:<user>:<workday>
// (the first outside channel), digest:<user>:<workday>:<channel> (the second) and digest:<user>:<workday>:app, so a
// second run the same day writes nothing new. Demo companies get none. A sandbox gets the in-app copy and skipped
// outside rows. Never throws: a company that fails is logged and the others go on. Not a "use server" module.
import { logFromRows } from "@/features/cases/persist";
import { relabelRows } from "@/lib/db/pseudonymise";
import { reduce } from "@/features/cases/reducer";
import { berlinDate, isWorkday, workdayOf } from "@/features/clock/calendar";
import { ROLES, type Role } from "@/config/roles";
import { flagsFor } from "@/features/flags";
import { ADD_MAIL_PREFIX, noticeChannelFor } from "@/features/notify/channels";
import { digestFor, DIGEST_TEMPLATE } from "@/features/notify/digest";
import { gateOf, prefOf } from "@/features/notify/gate";
import { TEAMS_SYSTEM, teamsApp } from "@/features/teams/config";
import { resolveRecipientLocale } from "@/i18n";
import { loadCalendar } from "@/lib/db/calendar";
import { getDb } from "@/lib/db/client";
import { companySeed } from "@/lib/db/companies";
import { prefsByCompany } from "@/lib/db/notify-prefs";
import { getIntegration } from "@/lib/db/integrations";
import { byId, readAll } from "@/lib/db/paged";
import type { OutboxDraft } from "@/features/notify/types";
import { teamsUserIds } from "@/lib/db/teams";
import { companyBaseUrl } from "@/server/case-notice";

/** A drafted row: the in-app copy is written as `sent`, now, and never delivered. */
type DigestRow = Omit<OutboxDraft, "status"> & { status: OutboxDraft["status"] | "sent"; sentAt?: Date };

/** The hour (Europe/Berlin) from which a working day's digest is written. */
export const DIGEST_HOUR = 7;

const berlinHour = (now: Date): number =>
  Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", hourCycle: "h23" }).format(now));

/** For these companies, one read each: their settings, their active people (no digest for a leaver) and what those people chose. */
async function readCompanies(ids: string[]) {
  const db = getDb();
  const [configs, users, prefsOf] = await Promise.all([
    // bounded: one row per company
    db.companyConfig.findMany({ where: { companyId: { in: ids } }, select: { companyId: true, notifications: true, n8n: true, noticeChannels: true, defaultLocale: true } }),
    readAll((page) => db.user.findMany({ where: { companyId: { in: ids }, active: true }, select: { id: true, companyId: true, email: true, role: true, locale: true }, orderBy: { id: "asc" }, ...page }), byId),
    prefsByCompany(ids),
  ]);
  return {
    configOf: new Map(configs.map((c) => [c.companyId, c])),
    usersOf: new Map(ids.map((id) => [id, users.filter((u) => u.companyId === id)])),
    prefsOf,
  };
}

/** One pass over every non-demo company. Returns how many digest rows were written. */
export async function runDigests(now: Date = new Date()): Promise<number> {
  if (berlinHour(now) < DIGEST_HOUR) return 0;
  const db = getDb();
  // small table: the companies of one stack
  const companies = await db.company.findMany({ where: { stage: { not: "demo" } }, select: { id: true, slug: true, stage: true, seedJson: true, entraTenantId: true }, orderBy: { id: "asc" } });
  const today: { company: (typeof companies)[number]; cal: Awaited<ReturnType<typeof loadCalendar>> }[] = [];
  for (const company of companies) {
    try {
      const cal = await loadCalendar(company.id);
      if (isWorkday(berlinDate(now), cal)) today.push({ company, cal });
    } catch (e) {
      console.warn(`[notify] digest ${company.slug}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  if (today.length === 0) return 0;

  let read: Awaited<ReturnType<typeof readCompanies>>;
  try {
    read = await readCompanies(today.map((t) => t.company.id));
  } catch (e) {
    console.warn(`[notify] digest: ${e instanceof Error ? e.message : String(e)}`);
    return 0;
  }

  let written = 0;
  for (const { company, cal } of today) {
    try {
      const config = read.configOf.get(company.id) ?? null;
      const gateCompany = { stage: company.stage, notifications: config?.notifications ?? false, n8n: config?.n8n ?? false };
      const users = read.usersOf.get(company.id) ?? [];
      const prefs = read.prefsOf.get(company.id) ?? [];
      // Opt-in and the company's switch decide whether a person gets a digest at all; a sandbox is judged per channel below.
      const wanting = users.filter((u) => gateOf({ ...gateCompany, stage: "pilot" }, "mail", DIGEST_TEMPLATE, prefOf(prefs, u.id, DIGEST_TEMPLATE)).send);
      if (wanting.length === 0) continue;

      // Teams works for the company: the app is set up, the switch is on, the tenant is known.
      const integration = teamsApp() ? await getIntegration(company.id, TEAMS_SYSTEM) : null;
      const teamsOn = !!integration?.on && !!company.entraTenantId;
      const teamsIds = teamsOn ? await teamsUserIds(company.id) : new Set<string>();
      const rule = noticeChannelFor(config, "digest");

      const seed = await companySeed(company);
      // sequential: one company's log in memory at a time
      const rows = await readAll((page) => db.caseEvent.findMany({
        where: { companyId: company.id },
        orderBy: { seq: "asc" },
        select: { id: true, seq: true, day: true, ts: true, type: true, actor: true, actorUserId: true, targetId: true, payload: true },
        ...page,
      }), byId);
      const log = logFromRows(await relabelRows(company.id, rows), workdayOf(now, cal));
      const state = reduce(seed, log);
      const baseUrl = companyBaseUrl(company.slug);
      const flags = await flagsFor(company.slug);
      const drafts: DigestRow[] = [];
      for (const u of wanting) {
        const role = ROLES.find((r): r is Role => r === u.role);
        const locale = resolveRecipientLocale({ userLocale: u.locale, companyLocale: config?.defaultLocale });
        const d = digestFor(u.id, state, seed.seats, locale, baseUrl, { flags: { projects: flags.projects, discussion: flags.discussion }, role, events: log.events });
        if (!d) continue;
        const email = u.email.trim() || null;
        const viaTeams = teamsOn && teamsIds.has(u.id);
        const addMail = prefs.some((r) => r.userId === u.id && r.template === `${ADD_MAIL_PREFIX}digest` && r.on);
        const channels: ("mail" | "teams")[] = rule === "mail" ? ["mail"] : rule === "both" ? (viaTeams ? ["mail", "teams"] : ["mail"]) : !viaTeams ? ["mail"] : addMail ? ["teams", "mail"] : ["teams"];
        const pref = prefOf(prefs, u.id, DIGEST_TEMPLATE);
        channels.forEach((channel, i) => {
          if (channel === "mail" && !email) return; // nothing to send to; the in-app copy still reaches the person
          const gate = gateOf(gateCompany, channel, DIGEST_TEMPLATE, pref);
          drafts.push({
            ...d, channel, key: i === 0 ? d.key : `${d.key}:${channel}`, address: channel === "mail" ? email : null,
            status: gate.send ? "pending" : "skipped", lastError: gate.send ? null : gate.reason,
          });
        });
        // The in-app copy never leaves: written as sent, now. One per person and day, whatever the channels.
        drafts.push({ ...d, channel: "inapp", key: `${d.key}:app`, address: null, status: "sent", sentAt: now });
      }
      // One whose (company, key) exists is left alone: a second run writes nothing.
      // sequential: written per company, so a company that fails leaves the others' rows
      written += drafts.length ? (await db.outboxMessage.createMany({ data: drafts.map((d) => ({ ...d, companyId: company.id })), skipDuplicates: true })).count : 0;
    } catch (e) {
      console.warn(`[notify] digest ${company.slug}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return written;
}
