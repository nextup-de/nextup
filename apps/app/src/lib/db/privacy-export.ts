// Data exports: the rows an export is built from and the DataExport bookkeeping. Every query is
// scoped by companyId. A list never carries the file; the file leaves only through exportFile.
import type { Prisma } from "@prisma/client";
import type { Row, ExportRows } from "@/features/privacy/types";
import { getDb } from "@/lib/db/client";
import type { OutboxDraft } from "@/features/notify/types";
import type { Tx } from "@/lib/db/org-edit";
import { byId, readAll } from "@/lib/db/paged";

export type DataExportRow = Prisma.DataExportGetPayload<{ omit: { file: true } }>;
/** The plain client or a `$transaction` client. */
export type ExportClient = Tx;

const rows = (x: unknown[]): Row[] => x as Row[];

/** The label each person has now: their pseudonym, else the anonymous handle, else the name. By user id only. */
async function identitiesOf(companyId: string): Promise<Record<string, string>> {
  const db = getDb();
  const [users, pseudonyms] = await Promise.all([
    readAll((page) => db.user.findMany({ where: { companyId }, select: { id: true, name: true, handle: true }, orderBy: { id: "asc" }, ...page }), byId),
    readAll(
      (page) => db.pseudonym.findMany({ where: { companyId }, select: { userId: true, label: true }, orderBy: { userId: "asc" }, ...page }),
      (p: { userId: string }) => ({ companyId_userId: { companyId, userId: p.userId } }),
    ),
  ]);
  const out: Record<string, string> = {};
  for (const u of users) out[u.id] = u.handle || u.name;
  for (const p of pseudonyms) out[p.userId] = p.label;
  return out;
}

const head = (companyId: string) =>
  getDb().company.findUniqueOrThrow({ where: { id: companyId }, select: { id: true, slug: true, name: true, mark: true, stage: true, anonymousHandles: true, createdAt: true } });

const USER_OMIT = { employeeId: true, loginCodeHash: true, entraOid: true, totpSecretSealed: true } as const;

export async function companyExportRows(companyId: string): Promise<ExportRows> {
  const db = getDb();
  const w = { where: { companyId } };
  const [company, identities, users, companyProfile, companyContextRun, orgUnits, orgRoles, seats, routingRules, goals, companyRules, floorAreas, floorDevices, calendar, companyConfig, events, caseViews, assistTurns, ideaDrafts, tickets, ticketReplies, integrations, auditEvents, retentionRules, privacyPolicy] = await Promise.all([
    head(companyId), identitiesOf(companyId),
    readAll((page) => db.user.findMany({ ...w, omit: USER_OMIT, orderBy: [{ createdAt: "asc" }, { id: "asc" }], ...page }), byId),
    db.companyProfile.findMany(w), db.companyContextRun.findMany(w), db.orgUnit.findMany(w), db.orgRole.findMany(w), // small table: one company's profile and structure
    readAll((page) => db.orgRoleHolder.findMany({ ...w, orderBy: { id: "asc" }, ...page }), byId),
    db.routingRule.findMany(w), db.goal.findMany(w), db.companyRule.findMany(w), db.floorArea.findMany(w), // small table: one company's settings
    db.floorDevice.findMany({ ...w, omit: { tokenHash: true, pairCodeHash: true } }), // small table: one company's floor devices
    db.companyCalendar.findMany(w), db.companyConfig.findMany(w), // small table: one row each
    readAll((page) => db.caseEvent.findMany({ ...w, orderBy: { seq: "asc" }, ...page }), byId),
    readAll(
      (page) => db.caseView.findMany({ ...w, orderBy: { caseId: "asc" }, ...page }),
      (v: { caseId: string }) => ({ companyId_caseId: { companyId, caseId: v.caseId } }),
    ),
    readAll((page) => db.assistTurn.findMany({ ...w, orderBy: [{ createdAt: "asc" }, { id: "asc" }], ...page }), byId),
    readAll((page) => db.ideaDraft.findMany({ where: { companyId, status: "published" }, orderBy: { id: "asc" }, ...page }), byId),
    readAll((page) => db.ticket.findMany({ ...w, omit: { screenshot: true, screenshotMime: true }, orderBy: [{ number: "asc" }, { id: "asc" }], ...page }), byId),
    readAll((page) => db.ticketReply.findMany({ ...w, orderBy: { id: "asc" }, ...page }), byId),
    db.integration.findMany({ ...w, omit: { secretSealed: true, webhookSecretSealed: true } }), // small table: one company's connectors
    readAll((page) => db.auditEvent.findMany({ ...w, orderBy: [{ at: "asc" }, { id: "asc" }], ...page }), byId),
    db.retentionRule.findMany(w), db.privacyPolicy.findMany(w), // small table: one company's privacy settings
  ]);
  return {
    company, exportedAt: new Date(), identities,
    tables: {
      users: rows(users), companyProfile: rows(companyProfile), companyContextRun: rows(companyContextRun), orgUnits: rows(orgUnits), orgRoles: rows(orgRoles), seats: rows(seats),
      routingRules: rows(routingRules), goals: rows(goals), companyRules: rows(companyRules), floorAreas: rows(floorAreas),
      floorDevices: rows(floorDevices), calendar: rows(calendar), companyConfig: rows(companyConfig), events: rows(events),
      caseViews: rows(caseViews), assistTurns: rows(assistTurns), ideaDrafts: rows(ideaDrafts), tickets: rows(tickets),
      ticketReplies: rows(ticketReplies), integrations: rows(integrations), auditEvents: rows(auditEvents),
      retentionRules: rows(retentionRules), privacyPolicy: rows(privacyPolicy),
    },
  };
}

export async function personExportRows(companyId: string, userId: string): Promise<ExportRows> {
  const db = getDb();
  const w = { companyId };
  // bounded: one person's tickets and drafts
  const tickets = await db.ticket.findMany({ where: { ...w, reporterId: userId }, orderBy: { number: "asc" } });
  const drafts = await db.ideaDraft.findMany({ where: { ...w, userId } }); // bounded: one person's drafts
  const [company, identities, users, seats, events, caseViews, ticketReplies, notifyPreferences, connections, auditEvents, assistTurns, ideaTurns] = await Promise.all([
    head(companyId), identitiesOf(companyId),
    db.user.findMany({ where: { ...w, id: userId }, omit: USER_OMIT }), // bounded: one person
    db.orgRoleHolder.findMany({ where: { ...w, userId } }), // bounded: one person's seats
    readAll((page) => db.caseEvent.findMany({ where: { ...w, actorUserId: userId }, orderBy: { seq: "asc" }, ...page }), byId),
    db.caseView.findMany({ where: { ...w, fromUserId: userId } }), // bounded: the cases one person raised
    db.ticketReply.findMany({ where: { ...w, ticketId: { in: tickets.map((t) => t.id) } } }), // bounded: the replies on one person's tickets
    db.notifyPreference.findMany({ where: { ...w, userId } }), // bounded: one person's preferences
    db.connection.findMany({ where: { ...w, userId }, select: { id: true, userId: true, provider: true, lastUsedAt: true, createdAt: true, updatedAt: true } }), // bounded: one person's connections
    readAll((page) => db.auditEvent.findMany({ where: { ...w, OR: [{ actorUserId: userId }, { targetId: userId }] }, orderBy: [{ at: "asc" }, { id: "asc" }], ...page }), byId),
    readAll((page) => db.assistTurn.findMany({ where: { ...w, userId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], ...page }), byId),
    db.ideaTurn.findMany({ where: { ...w, draftId: { in: drafts.map((d) => d.id) } } }), // bounded: the turns of one person's drafts
  ]);
  return {
    company, exportedAt: new Date(), identities,
    tables: {
      users: rows(users), seats: rows(seats), events: rows(events), caseViews: rows(caseViews), tickets: rows(tickets),
      ticketReplies: rows(ticketReplies), notifyPreferences: rows(notifyPreferences), connections: rows(connections),
      auditEvents: rows(auditEvents), assistTurns: rows(assistTurns), ideaDrafts: rows(drafts), ideaTurns: rows(ideaTurns),
    },
  };
}

export async function createExport(companyId: string, a: { kind: "company" | "person"; subjectUserId: string | null; requestedByUserId: string; deliverTo: "person" | "admin"; expiresAt: Date }): Promise<DataExportRow> {
  return getDb().dataExport.create({ data: { companyId, ...a, status: "preparing" }, omit: { file: true } });
}

/** Stores the file and flips the row to ready. Pass the transaction client to make it part of a larger commit. */
export async function markReady(companyId: string, id: string, file: Buffer, size: number, expiresAt: Date, client: ExportClient = getDb()): Promise<void> {
  await client.dataExport.update({ where: { id, companyId }, data: { status: "ready", file: new Uint8Array(file), sizeBytes: size, expiresAt, error: null } });
}

export async function markFailed(companyId: string, id: string, error: string): Promise<void> {
  await getDb().dataExport.updateMany({ where: { id, companyId }, data: { status: "failed", file: null, error: error.slice(0, 300) || "failed" } });
}

/** The company's exports, newest first, without file bytes. */
export function listExports(companyId: string): Promise<DataExportRow[]> {
  return readAll((page) => getDb().dataExport.findMany({ where: { companyId }, omit: { file: true }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], ...page }), byId);
}

export function getExport(companyId: string, id: string): Promise<DataExportRow | null> {
  return getDb().dataExport.findFirst({ where: { companyId, id }, omit: { file: true } });
}

/**
 * The file of a ready export, or null. Past `expiresAt` the bytes are dropped and the row is marked expired
 * before null comes back, so an expired file is gone whoever asks.
 */
export async function exportFile(companyId: string, id: string, now: Date): Promise<Buffer | null> {
  const db = getDb();
  const row = await db.dataExport.findFirst({ where: { companyId, id }, select: { status: true, expiresAt: true, file: true } });
  if (!row) return null;
  if (row.expiresAt.getTime() <= now.getTime() || row.status === "expired") {
    if (row.file !== null || row.status !== "expired") await db.dataExport.updateMany({ where: { companyId, id }, data: { file: null, status: "expired" } });
    return null;
  }
  return row.status === "ready" && row.file ? Buffer.from(row.file) : null;
}

/** Of these exports, the ones whose file was downloaded at least once (by the audit log). */
export async function downloadedExportIds(companyId: string, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  // bounded: one row for each of the exports given
  const rows = await getDb().auditEvent.findMany({
    where: { companyId, action: "audit.privacy.downloaded", targetKind: "export", targetId: { in: ids } },
    select: { targetId: true }, distinct: ["targetId"],
  });
  return new Set(rows.map((r) => r.targetId).filter((id): id is string => id !== null));
}

/** Marks an admin-only person copy as handed over, once: lands only on a row not marked yet. 1 if it did, else 0. */
export async function markDelivered(client: ExportClient, companyId: string, id: string, a: { byUserId: string; note: string | null; at: Date }): Promise<number> {
  const r = await client.dataExport.updateMany({
    where: { companyId, id, kind: "person", deliverTo: "admin", deliveredAt: null },
    data: { deliveredAt: a.at, deliveredByUserId: a.byUserId, deliveryNote: a.note },
  });
  return r.count;
}

/** Writes outbox rows through the caller's client, so the mail commits with the export. Same idempotency as enqueue. */
export async function enqueueIn(client: ExportClient, companyId: string, drafts: OutboxDraft[]): Promise<number> {
  if (drafts.length === 0) return 0;
  const r = await client.outboxMessage.createMany({ data: drafts.map((d) => ({ ...d, companyId })), skipDuplicates: true });
  return r.count;
}

/** Whether the export's time is up, whether or not a download has dropped the bytes yet. */
export const isExpired = (e: { status: string; expiresAt: Date }, now: Date = new Date()): boolean => e.status === "expired" || e.expiresAt.getTime() <= now.getTime();
