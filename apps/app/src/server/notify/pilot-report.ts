// The weekly pilot report mail: from DIGEST_HOUR on the first working day of an ISO week, every
// chosen active manager of a company in its pilot gets one `pilot.report` row in the outbox for the week before.
// Chosen means a stored pilot.report preference that is on - never the default-on rule. The key
// (pilot:<isoWeek>:<user>) makes a second run write nothing; the gate writes a sandbox company's rows as skipped.
// Never throws: a company that fails is logged and the others go on. Not a "use server" module.
import { berlinDate } from "@/features/clock/calendar";
import { gateOf, prefOf } from "@/features/notify/gate";
import { PILOT_REPORT_TEMPLATE, pilotReportDraft, pilotReportDue } from "@/features/pilot/report-mail";
import { resolveRecipientLocale } from "@/i18n";
import { loadCalendar } from "@/lib/db/calendar";
import { getDb } from "@/lib/db/client";
import type { PrefRow } from "@/lib/db/notify-prefs";
import { enqueue } from "@/lib/db/outbox";
import type { OutboxDraft } from "@/features/notify/types";
import { pilotWeek } from "@/server/read-models/pilot-week";
import { companyBaseUrl } from "@/server/case-notice";
import { DIGEST_HOUR } from "./digest";
import { errorText } from "@/lib/utils/errors";

/** One pass over every non-demo company (or only the one with this slug). Returns how many rows were written. */
export async function runPilotReports(now: Date = new Date(), only?: string): Promise<number> {
  const db = getDb();
  // small table: the companies of one stack
  const companies = await db.company.findMany({
    where: { stage: { not: "demo" }, ...(only ? { slug: only } : {}) },
    select: { id: true, slug: true, name: true, stage: true },
    orderBy: { id: "asc" },
  });
  const due: { company: (typeof companies)[number]; data: NonNullable<Awaited<ReturnType<typeof pilotWeek>>> }[] = [];
  for (const company of companies) {
    try {
      const monday = pilotReportDue(now, await loadCalendar(company.id), DIGEST_HOUR);
      if (!monday) continue;
      const data = await pilotWeek(company.id, monday, now);
      if (data) due.push({ company, data }); // none: not a report week of the pilot, or a week without a working day
    } catch (e) {
      warn(company.slug, now, e);
    }
  }
  if (due.length === 0) return 0;

  // One read each for all companies that are due: the chosen people, the active managers among them, the settings.
  const ids = due.map((d) => d.company.id);
  let chosen: { companyId: string; userId: string }[];
  let managers: { id: string; companyId: string; email: string; locale: string | null }[];
  let configs: { companyId: string; notifications: boolean; n8n: boolean; defaultLocale: string | null }[];
  let prefs: (PrefRow & { companyId: string })[];
  try {
    // bounded: the managers who chose the report, one row each
    chosen = await db.notifyPreference.findMany({ where: { companyId: { in: ids }, template: PILOT_REPORT_TEMPLATE, on: true }, select: { companyId: true, userId: true } });
    // bounded: one row per company
    configs = await db.companyConfig.findMany({ where: { companyId: { in: ids } }, select: { companyId: true, notifications: true, n8n: true, defaultLocale: true } });
    // bounded: the people chosen above
    managers = chosen.length === 0 ? [] : await db.user.findMany({
      where: { companyId: { in: ids }, id: { in: chosen.map((c) => c.userId) }, active: true, role: "manager" },
      select: { id: true, companyId: true, email: true, locale: true },
      orderBy: { id: "asc" },
    });
    // bounded: the managers above, a few templates each
    prefs = managers.length === 0 ? [] : await db.notifyPreference.findMany({
      where: { companyId: { in: ids }, userId: { in: managers.map((u) => u.id) } },
      select: { companyId: true, userId: true, template: true, on: true },
      orderBy: [{ userId: "asc" }, { template: "asc" }],
    });
  } catch (e) {
    warn("all", now, e);
    return 0;
  }

  let written = 0;
  for (const { company, data } of due) {
    try {
      if (!chosen.some((c) => c.companyId === company.id)) continue;
      const users = managers.filter((u) => u.companyId === company.id);
      const config = configs.find((c) => c.companyId === company.id);
      const gateCompany = { stage: company.stage, notifications: config?.notifications ?? false, n8n: config?.n8n ?? false };
      const own = prefs.filter((p) => p.companyId === company.id);
      const baseUrl = companyBaseUrl(company.slug);
      const drafts: OutboxDraft[] = [];
      for (const u of users) {
        const email = u.email.trim();
        if (!email) continue;
        const gate = gateOf(gateCompany, "mail", PILOT_REPORT_TEMPLATE, prefOf(own, u.id, PILOT_REPORT_TEMPLATE));
        const locale = resolveRecipientLocale({ userLocale: u.locale, companyLocale: config?.defaultLocale });
        const d = pilotReportDraft({ userId: u.id, company: company.name, week: data.week, report: data.report, locale, baseUrl });
        drafts.push({ ...d, address: email, status: gate.send ? "pending" : "skipped", lastError: gate.send ? null : gate.reason });
      }
      written += await enqueue(company.id, drafts);
    } catch (e) {
      warn(company.slug, now, e);
    }
  }
  return written;
}

const warn = (slug: string, now: Date, e: unknown): void =>
  console.warn(`[notify] pilot report ${slug} ${berlinDate(now)}: ${errorText(e)}`);
