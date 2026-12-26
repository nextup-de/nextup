// Does a Prisma argument object constrain the query to one company?
//
// Split out from client.ts on purpose: this half is pure, imports nothing, and is unit-tested in
// tests/unit/lib/db/tenant-guard.test.ts without a database or a generated client - so `npm test` stays
// DB-free and CI needs no change.
import { isObjectLike } from "@/lib/utils/guards";

/** Models whose rows belong to exactly one company. Anything else is unscoped by nature. */
export const TENANT_MODELS = new Set([
  "User",
  "CaseEvent",
  "ApiToken",
  "CompanyConfig",
  // Company knowledge - docs/COMPANY_KNOWLEDGE.md
  "CompanyProfile",
  "CompanyContextRun",
  "OrgUnit",
  "OrgRole",
  "OrgRoleHolder",
  "RoutingRule",
  "Goal",
  // Shop-floor access - docs/adr/0007-areas.md
  "FloorArea",
  "FloorDevice",
  "FloorCode",
  "FloorReference",
  // Raise-page assistant - docs/ASSISTANT.md
  "Document",
  "AssistTurn",
  // Idea studio - docs/IDEAS.md
  "IdeaDraft",
  "IdeaTurn",
  // Bug reports - docs/plans/2026-09-27_platform.md, "Tickets"
  "Ticket",
  "TicketReply",
  // Feature flags as admin.sellux.ch set them - src/features/flags
  "FeatureFlag",
  // People's own connections to sources read on their behalf - docs/plans/2026-10-22_sso-and-data-access.md
  "Connection",
  // A company's integration with another tool (Jira) - docs/plans/2026-10-29_jira-in-app.md
  "Integration",
  // A person's Teams chat with the bot
  "TeamsConversation",
  // What the brain's calls cost, no text and no person
  "AiCall",
  // The words of an agent suggestion or planning draft, no person
  "AgentText",
  // Company rules and the calendar (structure, clock)
  "CompanyRule",
  "CompanyCalendar",
  "ClockLease",
  // Who may open which case: the read model of the event log
  "CaseView",
  // Identity: SSO links, replay keys, the directory sync's run
  "ExternalIdentity",
  "SsoReplay",
  "DirectoryRun",
  // Notices out and webhooks
  "OutboxMessage",
  "NotifyCursor",
  "NotifyPreference",
  "WebhookSubscription",
  // Privacy, audit and retention
  "AuditEvent",
  "AuditExportRun",
  "DataExport",
  "RetentionRule",
  "RetentionRun",
  "PrivacyPolicy",
  "Pseudonym",
  // A support grant the company opened for the NextUp team
  "SupportGrant",
]);

/** Operations that must narrow by company through `where`. */
export const NEEDS_WHERE = new Set([
  "findFirst",
  "findFirstOrThrow",
  "findMany",
  "findUnique",
  "findUniqueOrThrow",
  "count",
  "aggregate",
  "groupBy",
  "update",
  "updateMany",
  "delete",
  "deleteMany",
]);

/** Operations that must carry the company through the rows they write. */
export const NEEDS_DATA = new Set(["create", "createMany", "createManyAndReturn"]);

/**
 * The one legitimate way to touch a tenant table without naming a company: a lookup by a column
 * that is globally unique, where the lookup is what DETERMINES the tenant.
 *
 * ApiToken.hash and User.loginCodeHash are the cases. A bearer token is the caller's whole identity - you cannot
 * scope the lookup by company, because which company it belongs to is exactly what you are
 * trying to find out. It is safe because the column is unique across the whole table, so the
 * query returns one row or none; the caller then compares that row's company to the one in the
 * URL and answers 403 if they differ (docs/INTEGRATIONS.md: "an event for company A sent with
 * company B's token is a 403, and that is a test").
 *
 * Every other ApiToken query - listing, revoking, marking used - stays scoped.
 *
 * A personal login code is the same thing for a person (src/features/auth/login-code.ts): the
 * login finds the User from the code alone, then compares that user's company to the one in the
 * URL and treats a mismatch as a wrong code.
 */
export const IDENTIFYING_LOOKUPS: Record<string, readonly string[]> = {
  ApiToken: ["hash"],
  User: ["loginCodeHash"],
  FloorDevice: ["tokenHash", "pairCodeHash"],
  FloorCode: ["codeHash"],
  FloorReference: ["hash"],
};

/** Operations allowed to use an identifying lookup: reads of a single row, nothing else. */
const IDENTIFYING_OPERATIONS = new Set(["findUnique", "findUniqueOrThrow", "findFirst"]);

function isIdentifyingLookup(model: string, operation: string, where: unknown): boolean {
  const columns = IDENTIFYING_LOOKUPS[model];
  if (!columns || !IDENTIFYING_OPERATIONS.has(operation)) return false;
  if (!isObjectLike(where)) return false;
  const keys = Object.keys(where);
  // Exactly the unique column and nothing else, so this cannot be widened into a general read.
  return keys.length === 1 && columns.includes(keys[0]) && where[keys[0]] !== undefined;
}

export class TenantScopeError extends Error {
  constructor(model: string, operation: string) {
    super(
      `${model}.${operation} ran without a companyId. Every query on a tenant table must name ` +
        `the company - go through src/lib/db/, never the raw client.`,
    );
    this.name = "TenantScopeError";
  }
}

/** A value that names one company or a list of them. `{ not: … }` and the like leave every other company in. */
function namesCompany(value: unknown): boolean {
  if (typeof value === "string") return true;
  if (!isObjectLike(value)) return false;
  return typeof value.equals === "string" || Array.isArray(value.in);
}

/**
 * True when `where` pins the query to a company, whatever else it says.
 *
 * Only what every returned row must meet counts: `companyId` at the top level, inside a compound unique
 * (`{ companyId_email: { companyId, email } }`), or in an AND. In an OR the other branch would return any company's
 * rows, in a NOT it returns every company but the one named, and in a relation it is another table's column.
 */
export function mentionsCompanyId(where: unknown): boolean {
  if (!isObjectLike(where)) return false;
  if (namesCompany(where.companyId)) return true;
  for (const [key, value] of Object.entries(where)) {
    // Prisma names a compound unique after its columns; companyId is one of them.
    if (key.split("_").includes("companyId") && isObjectLike(value) && namesCompany(value.companyId)) return true;
  }
  const and = where.AND;
  return Array.isArray(and) ? and.some(mentionsCompanyId) : mentionsCompanyId(and);
}

/** True when every row being written names its company, by id or by relation. */
export function dataNamesCompany(data: unknown): boolean {
  const rows = Array.isArray(data) ? data : [data];
  if (rows.length === 0) return false;
  return rows.every(
    (row) => isObjectLike(row) && (row.companyId !== undefined || row.company !== undefined),
  );
}

/**
 * The guard, expressed without Prisma types so it can be tested directly.
 * Returns null when the call is allowed, or the reason it is not.
 */
export function scopeViolation(
  model: string | undefined,
  operation: string,
  args: unknown,
): TenantScopeError | null {
  if (!model || !TENANT_MODELS.has(model)) return null;

  const a = isObjectLike(args) ? args : {};

  if (NEEDS_WHERE.has(operation) && !mentionsCompanyId(a.where)) {
    if (isIdentifyingLookup(model, operation, a.where)) return null;
    return new TenantScopeError(model, operation);
  }
  if (NEEDS_DATA.has(operation) && !dataNamesCompany(a.data)) {
    return new TenantScopeError(model, operation);
  }
  // upsert has to satisfy both halves: it either finds a row or writes one.
  if (operation === "upsert" && !(mentionsCompanyId(a.where) && dataNamesCompany(a.create))) {
    return new TenantScopeError(model, operation);
  }
  return null;
}

/** The one company id a `where` names, at its top level or in a compound unique; null when it names none, or not by one plain id. */
function companyIn(where: unknown): string | null {
  if (!isObjectLike(where)) return null;
  if (typeof where.companyId === "string") return where.companyId;
  for (const [key, value] of Object.entries(where)) {
    if (key.split("_").includes("companyId") && isObjectLike(value) && typeof value.companyId === "string") return value.companyId;
  }
  return null;
}

/** The one company every row written belongs to, or null. */
function companyOfRows(data: unknown): string | null {
  const ids = new Set((Array.isArray(data) ? data : [data]).map((row: unknown) => {
    if (!isObjectLike(row)) return null;
    if (typeof row.companyId === "string") return row.companyId;
    const to = isObjectLike(row.company) ? row.company.connect : undefined;
    return isObjectLike(to) && typeof to.id === "string" ? to.id : null;
  }));
  const [only] = ids;
  return ids.size === 1 ? only : null;
}

/**
 * Whose rows a write changes, for what is forgotten after it (company-memo.ts): one company's id, or null when the arguments do not say so
 * plainly. Null is always right, only slower.
 */
export function companyOfWrite(model: string, operation: string, args: unknown): string | null {
  const a = isObjectLike(args) ? args : {};
  if (model === "Company") {
    const named = !NEEDS_DATA.has(operation) && operation !== "upsert" && isObjectLike(a.where) ? a.where.id : null;
    return typeof named === "string" ? named : null;
  }
  if (NEEDS_DATA.has(operation)) return companyOfRows(a.data);
  const id = companyIn(a.where);
  // A row that changes hands belongs to two companies.
  const written = operation === "upsert" ? [a.create, a.update] : [a.data];
  const other = (d: Record<string, unknown>) => (d.companyId !== undefined && d.companyId !== id) || (d.company !== undefined && companyOfRows(d) !== id);
  const moved = written.some((d) => isObjectLike(d) && other(d));
  return moved ? null : id;
}
