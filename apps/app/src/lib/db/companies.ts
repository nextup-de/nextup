// Company reads. The only place that turns database rows into the shapes the app already knows
// (`Tenant` from features/tenant, `Seed` from features/demo), so swapping the store never
// reaches the pages.
import type { Prisma } from "@prisma/client";
import type { Role } from "@/config/roles";
import type { DemoCompany, DemoUser } from "@/features/tenant/types";
import type { Seed } from "@/features/company/types";
import { DEMO_CLOCK } from "@/features/clock/types";
import { parseSeed } from "@/features/company/parse";
import { structureSeed } from "@/features/knowledge";
import type { Knowledge } from "@/features/knowledge/types";
import { loadApprovalConfig } from "./approvals-config";
import { loadCalendar } from "./calendar";
import { getDb, type Db } from "./client";
import { memo, memoBySlug } from "./company-memo";
import { loadKnowledge } from "./knowledge";
import { loadCompanyRules, loadMovSinceDay } from "./rules";
import { loadLoopRules } from "./loop";
import { likeLiteral } from "./exact-match";

/** A company row, in the shape the app has always used. Its people are read apart (`companyPeople`): most callers need none of them. */
export type CompanyRecord = Omit<DemoCompany, "users"> & { id: string; stage: string; demoDay: number };

const RECORD = { id: true, slug: true, name: true, mark: true, anonymousHandles: true, stage: true, demoDay: true } as const;
const PERSON = { id: true, name: true, email: true, role: true, dept: true, handle: true } as const;

type PersonRow = { id: string; name: string; email: string; role: string; dept: string; handle: string | null };
const toPerson = ({ handle, role, ...u }: PersonRow): DemoUser => ({ ...u, role: role as Role, ...(handle ? { handle } : {}) });

export function findCompanyBySlug(slug: string): Promise<CompanyRecord | null> {
  return memoBySlug("tenant", slug, async (isOf) => {
    const row = await getDb().company.findUnique({ where: { slug }, select: RECORD });
    if (row) isOf(row.id);
    return row;
  });
}

/** Everybody of the company, by name. */
export function companyPeople(companyId: string): Promise<DemoUser[]> {
  return memo("people", companyId, async () => {
    // all rows: the redaction must know every name, and the demo's person switch lists everybody
    const rows = await getDb().user.findMany({ where: { companyId }, orderBy: { name: "asc" }, select: PERSON });
    return rows.map(toPerson);
  });
}

/** One person of the company, or null. */
export async function companyPerson(companyId: string, userId: string): Promise<DemoUser | null> {
  const row = await getDb().user.findFirst({ where: { id: userId, companyId }, select: PERSON });
  return row && toPerson(row);
}

/**
 * The company with this slug, only the fields in `select`, or null. Read fresh every time (not memoised like
 * `findCompanyBySlug`), so it is the one to use for a check that must see the latest stage or right after a write.
 * `db`: a transaction's client when the read belongs to one.
 */
export function companyBySlug<S extends Prisma.CompanySelect>(slug: string, select: S, db: Pick<Db, "company"> = getDb()) {
  return db.company.findUnique({ where: { slug }, select });
}

/** The id of the company with this slug, or null. Read fresh, as `companyBySlug`. */
export async function companyIdBySlug(slug: string, db: Pick<Db, "company"> = getDb()): Promise<string | null> {
  return (await companyBySlug(slug, { id: true }, db))?.id ?? null;
}

/** The company with this id, only the fields in `select`, or null. Read fresh, as `companyBySlug`. */
export function companyById<S extends Prisma.CompanySelect>(companyId: string, select: S) {
  return getDb().company.findUnique({ where: { id: companyId }, select });
}

/** As `companyById`, but throws when the company is gone: for a page past the guard, where that cannot happen. */
export function companyByIdOrThrow<S extends Prisma.CompanySelect>(companyId: string, select: S) {
  return getDb().company.findUniqueOrThrow({ where: { id: companyId }, select });
}

/** The company's settings row (`CompanyConfig`), only the fields in `select`, or null when it has none yet. */
export function companyConfigOf<S extends Prisma.CompanyConfigSelect>(companyId: string, select: S) {
  return getDb().companyConfig.findUnique({ where: { companyId }, select });
}

/** The company's "About the company" texts (`CompanyProfile`), only the fields in `select`, or null when unwritten. */
export function companyProfileOf<S extends Prisma.CompanyProfileSelect>(companyId: string, select: S) {
  return getDb().companyProfile.findUnique({ where: { companyId }, select });
}

/** Login step 1: which company owns this work-email domain? */
export async function findCompanyByEmailDomain(email: string): Promise<CompanyRecord | null> {
  const domain = email.split("@")[1]?.toLowerCase();
  if (!domain) return null;
  return getDb().company.findFirst({
    where: { users: { some: { email: { endsWith: "@" + likeLiteral(domain), mode: "insensitive" } } } },
    select: RECORD,
  });
}

/**
 * The company's content. Throws SeedShapeError if the blob is not a Seed. Depts, people, routes,
 * goals and rules come from the tables only (docs/COMPANY_KNOWLEDGE.md); a company without rows has
 * none, whatever its blob holds.
 */
export function loadSeed(slug: string): Promise<Seed | null> {
  return memoBySlug("seed", slug, async (isOf) => {
    const row = await companyBySlug(slug, { id: true, seedJson: true, stage: true });
    if (row) isOf(row.id);
    return row ? companySeed(row) : null;
  });
}

/** The same, for a company row already in hand. Use this, not parseSeed(seedJson), anywhere a
 *  route owner, the org chart, goals or rules matter - the blob's structure is ignored (no fallback). */
export async function companySeed(row: { id: string; seedJson: unknown; stage?: string }, loaded?: Knowledge): Promise<Seed> {
  // `loaded`: the caller already read the company's knowledge (the clock needs it for the seat above a desk).
  const [knowledge, rules, loop, calendar, movSince, approvals, managers] = await Promise.all([
    loaded ?? loadKnowledge(row.id), loadCompanyRules(row.id), loadLoopRules(row.id), loadCalendar(row.id), loadMovSinceDay(row.id), loadApprovalConfig(row.id),
    // The people with the app role manager: the fallback seat of a company without a review or triage role is theirs.
    // bounded: the company's admins (role manager), a handful
    getDb().user.findMany({ where: { companyId: row.id, role: "manager", active: true }, select: { id: true }, orderBy: { id: "asc" } }),
  ]);
  // A demo company runs on the simulated day; every other stage on the working-day calendar.
  // Callers that did not select the stage get it looked up, so no row is ever guessed to be a real company.
  const stage = row.stage ?? (await getDb().company.findUnique({ where: { id: row.id }, select: { stage: true } }))?.stage ?? "demo";
  const clock = stage === "demo" ? DEMO_CLOCK : ({ mode: "workdays", calendar } as const);
  // The rules after the routing come from CompanyConfig, never from the blob (src/features/loop/rules.ts).
  return { ...structureSeed(parseSeed(row.seedJson), knowledge, rules), loop: { ...loop, deadlineHandover: rules.deadlineHandover, escalationDays: rules.escalationDays, projectStartDays: rules.projectStartDays, blockedDays: rules.blockedDays ?? loop.blockedDays, noReasonMin: rules.noReasonMin ?? loop.noReasonMin, appealDays: rules.appealDays ?? loop.appealDays, questionDays: rules.questionDays ?? loop.questionDays, ...(rules.overloadAt ? { overloadAt: rules.overloadAt } : {}), movSinceDay: movSince ?? 0, measure: rules.steps.measure, recognition: rules.steps.recognition }, clock, approvals, managerUserIds: managers.map((u) => u.id) };
}
