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
import { berlinDate, berlinHour, isWorkday, workdayOf } from "@/features/clock/calendar";
import { ROLES, type Role } from "@/config/roles";
import { flagsFor } from "@/server/flags";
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
import { errorText } from "@/lib/utils/errors";

/** A drafted row: the in-app copy is written as `sent`, now, and never delivered. */
type DigestRow = Omit<OutboxDraft, "status"> & { status: OutboxDraft["status"] | "sent"; sentAt?: Date };

/** The hour (Europe/Berlin) from which a working day's digest is written. */
export const DIGEST_HOUR = 7;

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

type Company = { id: string; slug: string; stage: string; seedJson: unknown; entraTenantId: string | null };
type Calendar = Awaited<ReturnType<typeof loadCalendar>>;
type Read = Awaited<ReturnType<typeof readCompanies>>;
type Prefs = NonNullable<ReturnType<Read["prefsOf"]["get"]>>;
type Outside = "mail" | "teams";

const warn = (e: unknown, slug?: string) => console.warn(`[notify] digest${slug ? " " + slug : ""}: ${errorText(e)}`);

/** The companies whose calendar has a working day today. */
async function workingToday(companies: Company[], now: Date) {
  const today: { company: Company; cal: Calendar }[] = [];
  for (const company of companies) {
    try {
      const cal = await loadCalendar(company.id);
      if (isWorkday(berlinDate(now), cal)) today.push({ company, cal });
    } catch (e) {
      warn(e, company.slug);
    }
  }
  return today;
}

/** One pass over every non-demo company. Returns how many digest rows were written. */
export async function runDigests(now: Date = new Date()): Promise<number> {
  if (berlinHour(now) < DIGEST_HOUR) return 0;
  // small table: the companies of one stack
  const companies = await getDb().company.findMany({ where: { stage: { not: "demo" } }, select: { id: true, slug: true, stage: true, seedJson: true, entraTenantId: true }, orderBy: { id: "asc" } });
  const today = await workingToday(companies, now);
  if (today.length === 0) return 0;

  let read: Read;
  try {
    read = await readCompanies(today.map((t) => t.company.id));
  } catch (e) {
    warn(e);
    return 0;
  }

  let written = 0;
  for (const { company, cal } of today) {
    try {
      written += await digestsOf(company, cal, read, now);
    } catch (e) {
      warn(e, company.slug);
    }
  }
  return written;
}

/** One company's digests of today. Returns how many rows were written. */
async function digestsOf(company: Company, cal: Calendar, read: Read, now: Date): Promise<number> {
  const config = read.configOf.get(company.id) ?? null;
  const gateCompany = { stage: company.stage, notifications: config?.notifications ?? false, n8n: config?.n8n ?? false };
  const users = read.usersOf.get(company.id) ?? [];
  const prefs = read.prefsOf.get(company.id) ?? [];
  // Opt-in and the company's switch decide whether a person gets a digest at all; a sandbox is judged per channel below.
  const wanting = users.filter((u) => gateOf({ ...gateCompany, stage: "pilot" }, "mail", DIGEST_TEMPLATE, prefOf(prefs, u.id, DIGEST_TEMPLATE)).send);
  if (wanting.length === 0) return 0;

  const inTeams = await teamsPeople(company);
  const rule = noticeChannelFor(config, "digest");
  const { seed, log, state } = await companyState(company, cal, now);
  const baseUrl = companyBaseUrl(company.slug);
  const { projects, discussion } = await flagsFor(company.slug);
  const drafts: DigestRow[] = [];
  for (const u of wanting) {
    const role = ROLES.find((r): r is Role => r === u.role);
    const locale = resolveRecipientLocale({ userLocale: u.locale, companyLocale: config?.defaultLocale });
    const d = digestFor(u.id, state, seed.seats, locale, baseUrl, { flags: { projects, discussion }, role, events: log.events });
    if (!d) continue;
    outsideChannels(rule, inTeams.has(u.id), alsoByMail(prefs, u.id)).forEach((channel, i) => {
      const address = channel === "mail" ? u.email.trim() : null;
      if (address === "") return; // nothing to send to; the in-app copy still reaches the person
      const gate = gateOf(gateCompany, channel, DIGEST_TEMPLATE, prefOf(prefs, u.id, DIGEST_TEMPLATE));
      drafts.push({
        ...d, channel, key: i === 0 ? d.key : `${d.key}:${channel}`, address, status: gate.send ? "pending" : "skipped", lastError: gate.send ? null : gate.reason,
      });
    });
    // The in-app copy never leaves: written as sent, now. One per person and day, whatever the channels.
    drafts.push({ ...d, channel: "inapp", key: `${d.key}:app`, address: null, status: "sent", sentAt: now });
  }
  if (drafts.length === 0) return 0;
  // One whose (company, key) exists is left alone: a second run writes nothing.
  // sequential: written per company, so a company that fails leaves the others' rows
  const { count } = await getDb().outboxMessage.createMany({ data: drafts.map((d) => ({ ...d, companyId: company.id })), skipDuplicates: true });
  return count;
}

/** Whom Teams reaches; nobody unless it works for the company: the app is set up, the switch is on, the tenant is known. */
async function teamsPeople(company: Company): Promise<ReadonlySet<string>> {
  const integration = teamsApp() ? await getIntegration(company.id, TEAMS_SYSTEM) : null;
  return integration?.on && company.entraTenantId ? teamsUserIds(company.id) : new Set();
}

/** The company as its log leaves it today. */
async function companyState(company: Company, cal: Calendar, now: Date) {
  const seed = await companySeed(company);
  // sequential: one company's log in memory at a time
  const rows = await readAll((page) => getDb().caseEvent.findMany({
    where: { companyId: company.id },
    orderBy: { seq: "asc" },
    select: { id: true, seq: true, day: true, ts: true, type: true, actor: true, actorUserId: true, targetId: true, payload: true },
    ...page,
  }), byId);
  const log = logFromRows(await relabelRows(company.id, rows), workdayOf(now, cal));
  return { seed, log, state: reduce(seed, log) };
}

const alsoByMail = (prefs: Prefs, userId: string) => prefs.some((r) => r.userId === userId && r.template === `${ADD_MAIL_PREFIX}digest` && r.on);

/** The outside channels of one person's digest, the first of them with the plain key. Teams only for one it reaches; everyone else gets mail. */
function outsideChannels(rule: ReturnType<typeof noticeChannelFor>, viaTeams: boolean, addMail: boolean): Outside[] {
  if (rule === "mail" || !viaTeams) return ["mail"];
  if (rule === "both") return ["mail", "teams"];
  return addMail ? ["teams", "mail"] : ["teams"];
}
