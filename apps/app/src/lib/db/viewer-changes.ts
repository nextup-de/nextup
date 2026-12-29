// "Is there anything newer for this person?", answered without their log: a mark that differs once something they
// already receive has changed. The shell's layout sends it along with the log, and an open tab asks for it again every
// few seconds (app/api/[company]/changes) and refreshes only when it is another one.
//
// It covers what loadLogFor sends (viewer-log.ts) and nothing else: the cases the viewer may open (their CaseView rows,
// written anew after each event on the case or on its project), the events of drafts a provisional yes opened on them,
// the events everybody gets (idea.* and those without a target), and the viewer's own notices. Roles, settings and
// what only time changes are not in it; the page stamp says when those changed (server/shell-data.ts), which a tab asks for every minute.
import { createHmac } from "node:crypto";
import { Prisma } from "@prisma/client";
import { getDb } from "./client";
import { visibleTo } from "./projections/visible";

type Tally = { n: number; mark: string | null };

/**
 * The events of drafts a provisional yes opened on a case the viewer may open. `ARRAY(...)` and `IS TRUE` keep the two lookups from
 * becoming joins: the drafts are found first, once, and then only their own events are read; the viewer's cases are read once and
 * hashed. As joins, right after a large import (before Postgres has counted the new rows) they compared every event with every
 * other and ran into the statement timeout.
 */
export const draftTally = (companyId: string, keys: string[]) => Prisma.sql`
  SELECT count(*)::int AS n, max(e."seq")::text AS mark FROM "CaseEvent" e
  WHERE e."companyId" = ${companyId} AND e."targetId" = ANY(ARRAY(
    SELECT coalesce(y."payload"->>'projectId', 'p_' || y."id") FROM "CaseEvent" y
    WHERE y."companyId" = ${companyId} AND y."type" = 'case.provisional' AND (y."targetId" IN (
      SELECT v."caseId" FROM "CaseView" v WHERE v."companyId" = ${companyId} AND v."accessKeys" && ${keys}::text[]
    )) IS TRUE
  ))`;

/** What has been counted, in this order: the viewer's keys, their cases, the drafts on them, what everybody gets, their notices. `except`: targets left out. */
async function tallies(companyId: string, userId: string, except: readonly string[]): Promise<unknown[]> {
  const db = getDb();
  const but = (column: Prisma.Sql) => (except.length === 0 ? Prisma.empty : Prisma.sql` AND NOT (${column} = ANY(${[...except]}::text[]))`);
  const [keys, shipped] = await Promise.all([visibleTo(companyId, userId), db.caseView.count({ where: { companyId } })]);
  const [cases, drafts, shared, notices] = await Promise.all([
    db.$queryRaw<Tally[]>`
      SELECT count(*)::int AS n, sum(extract(epoch FROM "updatedAt") * 1000)::bigint::text AS mark FROM "CaseView"
      WHERE "companyId" = ${companyId} AND "accessKeys" && ${keys}::text[]${but(Prisma.sql`"caseId"`)}`,
    db.$queryRaw<Tally[]>(Prisma.sql`${draftTally(companyId, keys)}${but(Prisma.sql`e."targetId"`)}`),
    // No row yet (a new company, or its first rows failed): loadLogFor writes them when it is asked, so any event is a reason to ask.
    shipped === 0
      ? db.$queryRaw<Tally[]>`SELECT count(*)::int AS n, max("seq")::text AS mark FROM "CaseEvent" WHERE "companyId" = ${companyId}`
      : db.$queryRaw<Tally[]>`
          SELECT count(*)::int AS n, max("seq")::text AS mark FROM "CaseEvent"
          WHERE "companyId" = ${companyId} AND ("targetId" IS NULL OR "type" LIKE 'idea.%')`,
    db.$queryRaw<Tally[]>`
      SELECT count(*)::int AS n, count("readAt")::text AS mark FROM "OutboxMessage"
      WHERE "companyId" = ${companyId} AND "recipientUserId" = ${userId} AND "channel" = 'inapp'`,
  ]);
  return [[...keys].sort(), cases, drafts, shared, notices];
}

/** Keyed with the server's secret, so the text says nothing but "the same" or "another", not how much there is. */
const sealed = (companyId: string, userId: string, counted: unknown[]): string =>
  createHmac("sha256", process.env.AUTH_SECRET ?? "").update(JSON.stringify([companyId, userId, ...counted])).digest("base64url");

/**
 * The viewer's mark. Counts and sums, never just a newest one: a row whose write began earlier may be committed later.
 */
export async function changeMarkFor(companyId: string, userId: string): Promise<string> {
  return sealed(companyId, userId, await tallies(companyId, userId, []));
}

/** The same without these targets (cases and projects): what a write around them must leave as it was. */
export async function restMarkFor(companyId: string, userId: string, except: readonly string[]): Promise<string> {
  return sealed(companyId, userId, await tallies(companyId, userId, except));
}
