// What the app shell sends the browser of one signed-in person: their part of the log and the seed that goes with it. The one place both are
// put together, and where people under a handle get the ids made for one idea (server/veil.ts); tests/db/anonymous-ids.test.ts reads what comes out.
import { createHmac } from "node:crypto";
import type { Viewer } from "@/features/auth/session";
import type { EventLog } from "@/features/cases/events";
import type { ShellPart } from "@/features/cases/shell-news";
import type { Seed } from "@/features/company/types";
import { orDemo } from "@/lib/db/client";
import { dayOfCompany } from "@/lib/db/events";
import { loadMembers } from "@/lib/db/knowledge";
import { pseudonymLabelsFor } from "@/lib/db/pseudonymise";
import { leaversOf } from "@/lib/db/users";
import { policyFor } from "@/config/stages";
import { getLocale } from "@/i18n/server";
import { buildId } from "@/server/build-id";
import { flagsFor } from "@/server/flags";
import { consoleHrefFor, personLinksFor } from "@/server/read-models/people";
import { findTenant, peopleOf, personOf } from "@/server/tenant";
import { veilFor } from "@/server/veil";
import { loadLogFor, loadPartFor, membersOfViewer, seedForViewer, type LogPart, type LogViewer } from "@/lib/db/viewer-log";

type ShellData = { log: EventLog | null; seed: Seed };

/** Only what this viewer may open inside the window; the rest of a case loads on its own page. No CaseView rows yet = the full log and the full seed. */
export async function shellDataFor(who: LogViewer & { companyId: string }, fullSeed: Seed): Promise<ShellData> {
  const viewer = { userId: who.userId, role: who.role };
  return orDemo<ShellData>(async () => {
    const [shipped, members] = await Promise.all([loadLogFor(who.companyId, viewer, new Date(), fullSeed), membersOfViewer(who.companyId, who.userId)]);
    const cut = shipped.caseIds && shipped.projectIds ? seedForViewer(fullSeed, shipped.caseIds, shipped.projectIds) : fullSeed;
    const { events, seed, facts } = await veilFor(who.companyId, viewer, shipped.log.events, cut, fullSeed);
    return { log: { events, day: shipped.log.day }, seed: { ...seed, ...(members.length ? { members } : {}), viewerFacts: facts } };
  }, () => ({ log: null, seed: fullSeed }));
}

/** The part of the shell that hangs on some cases, with what decides whether it is all that a write around them changes (server/shell-news.ts). */
export type SentPart = ShellPart & Pick<LogPart, "openable" | "shipped" | "full" | "seqs"> & { day: number };

/** What shellDataFor sends of these cases and projects, and of nothing else but the events everybody gets. Null: only the whole will do. */
export async function shellPartFor(who: LogViewer & { companyId: string }, fullSeed: Seed, ids: readonly string[]): Promise<SentPart | null> {
  const viewer = { userId: who.userId, role: who.role };
  const part = await loadPartFor(who.companyId, viewer, ids, fullSeed);
  if (part === null) return null;
  const { openable, shipped, full, seqs, projectIds } = part;
  const { events, seed, facts } = await veilFor(who.companyId, viewer, part.log.events, seedForViewer(fullSeed, shipped, projectIds), fullSeed);
  return { events, cases: seed.cases, projects: seed.projects ?? [], facts, openable, shipped, full, seqs, day: part.log.day };
}

const sealed = (all: unknown[]): string => createHmac("sha256", process.env.AUTH_SECRET ?? "").update(JSON.stringify(all)).digest("base64url");

/**
 * What the rest of the shell stands at: the seed with its seats, roles and rules, the people, the switches, the viewer and the company's day.
 * Another stamp means that more changed than the log. Keyed like the change mark, so it says nothing else.
 */
export async function shellStampFor(who: Viewer, fullSeed: Seed): Promise<string> {
  const { companyId, companySlug, userId, name, handle, role } = who;
  const rest = await Promise.all([
    findTenant(companySlug), flagsFor(companySlug), loadMembers(companyId), personLinksFor(companyId), pseudonymLabelsFor(companyId), dayOfCompany(companyId),
  ]);
  return sealed([companyId, userId, name, handle, role, fullSeed, rest]);
}

/**
 * The shell's stamp together with what the layout and the pages drawn from the workspace show beside it: the viewer's own row (a demo company's
 * dev panel lists everybody), the way to the console, who has left, the language, and the build that made the page. An open tab asks for it every
 * minute instead of loading the page (components/workspace/pollForChanges.ts): what those show and is not in here would reach it late.
 */
export async function pageStampFor(who: Viewer, stamp: string): Promise<string> {
  const { companyId, companySlug, userId } = who;
  const tenant = await findTenant(companySlug);
  const people = tenant && (policyFor(tenant.stage ?? "demo").switchPerson ? peopleOf(tenant) : personOf(tenant, userId));
  const beside = await Promise.all([people, consoleHrefFor(companyId, userId), leaversOf(companyId), getLocale()]);
  return sealed([stamp, beside, buildId()]);
}
