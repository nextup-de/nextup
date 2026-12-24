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

/** Starts every read at once and gives the rows under the names the reads were given. */
async function tablesOf(reads: Record<string, PromiseLike<unknown[]>>): Promise<ExportRows["tables"]> {
  const names = Object.keys(reads);
  const found = await Promise.all(Object.values(reads));
  return Object.fromEntries(names.map((name, i) => [name, found[i] as Row[]]));
}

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

const HEAD = { id: true, slug: true, name: true, mark: true, stage: true, anonymousHandles: true, createdAt: true } as const;
const head = (companyId: string) => getDb().company.findUniqueOrThrow({ where: { id: companyId }, select: HEAD });

const USER_OMIT = { employeeId: true, loginCodeHash: true, entraOid: true, totpSecretSealed: true } as const;
const CONNECTION = { id: true, userId: true, provider: true, lastUsedAt: true, createdAt: true, updatedAt: true } as const;

const OLDEST_FIRST: [{ createdAt: "asc" }, { id: "asc" }] = [{ createdAt: "asc" }, { id: "asc" }];
const AUDIT_ORDER: [{ at: "asc" }, { id: "asc" }] = [{ at: "asc" }, { id: "asc" }];
const TICKET_ORDER: [{ number: "asc" }, { id: "asc" }] = [{ number: "asc" }, { id: "asc" }];

export async function companyExportRows(companyId: string): Promise<ExportRows> {
  const db = getDb();
  const w = { where: { companyId } };
  const [company, identities, tables] = await Promise.all([head(companyId), identitiesOf(companyId), tablesOf({
    users: readAll((page) => db.user.findMany({ ...w, omit: USER_OMIT, orderBy: OLDEST_FIRST, ...page }), byId),
    companyProfile: db.companyProfile.findMany(w), // small table: one company's profile
    companyContextRun: db.companyContextRun.findMany(w), // small table: one company's profile
    orgUnits: db.orgUnit.findMany(w), // small table: one company's structure
    orgRoles: db.orgRole.findMany(w), // small table: one company's structure
    seats: readAll((page) => db.orgRoleHolder.findMany({ ...w, orderBy: { id: "asc" }, ...page }), byId),
    routingRules: db.routingRule.findMany(w), // small table: one company's settings
    goals: db.goal.findMany(w), // small table: one company's settings
    companyRules: db.companyRule.findMany(w), // small table: one company's settings
    floorAreas: db.floorArea.findMany(w), // small table: one company's settings
    floorDevices: db.floorDevice.findMany({ ...w, omit: { tokenHash: true, pairCodeHash: true } }), // small table: one company's floor devices
    calendar: db.companyCalendar.findMany(w), // small table: one row
    companyConfig: db.companyConfig.findMany(w), // small table: one row
    events: readAll((page) => db.caseEvent.findMany({ ...w, orderBy: { seq: "asc" }, ...page }), byId),
    caseViews: readAll(
      (page) => db.caseView.findMany({ ...w, orderBy: { caseId: "asc" }, ...page }),
      (v: { caseId: string }) => ({ companyId_caseId: { companyId, caseId: v.caseId } }),
    ),
    assistTurns: readAll((page) => db.assistTurn.findMany({ ...w, orderBy: OLDEST_FIRST, ...page }), byId),
    ideaDrafts: readAll((page) => db.ideaDraft.findMany({ where: { companyId, status: "published" }, orderBy: { id: "asc" }, ...page }), byId),
    tickets: readAll(
      (page) => db.ticket.findMany({ ...w, omit: { screenshot: true, screenshotMime: true }, orderBy: TICKET_ORDER, ...page }), byId,
    ),
    ticketReplies: readAll((page) => db.ticketReply.findMany({ ...w, orderBy: { id: "asc" }, ...page }), byId),
    // small table: one company's connectors
    integrations: db.integration.findMany({ ...w, omit: { secretSealed: true, webhookSecretSealed: true } }),
    auditEvents: readAll((page) => db.auditEvent.findMany({ ...w, orderBy: AUDIT_ORDER, ...page }), byId),
    retentionRules: db.retentionRule.findMany(w), // small table: one company's privacy settings
    privacyPolicy: db.privacyPolicy.findMany(w), // small table: one company's privacy settings
  })]);
  return { company, exportedAt: new Date(), identities, tables };
}

export async function personExportRows(companyId: string, userId: string): Promise<ExportRows> {
  const db = getDb();
  const w = { companyId };
  // bounded: one person's tickets and drafts
  const tickets = await db.ticket.findMany({ where: { ...w, reporterId: userId }, orderBy: { number: "asc" } });
  const drafts = await db.ideaDraft.findMany({ where: { ...w, userId } }); // bounded: one person's drafts
  const byOrAboutThem = { ...w, OR: [{ actorUserId: userId }, { targetId: userId }] };
  const [company, identities, tables] = await Promise.all([head(companyId), identitiesOf(companyId), tablesOf({
    users: db.user.findMany({ where: { ...w, id: userId }, omit: USER_OMIT }), // bounded: one person
    seats: db.orgRoleHolder.findMany({ where: { ...w, userId } }), // bounded: one person's seats
    events: readAll((page) => db.caseEvent.findMany({ where: { ...w, actorUserId: userId }, orderBy: { seq: "asc" }, ...page }), byId),
    caseViews: db.caseView.findMany({ where: { ...w, fromUserId: userId } }), // bounded: the cases one person raised
    tickets: Promise.resolve(tickets),
    // bounded: the replies on one person's tickets
    ticketReplies: db.ticketReply.findMany({ where: { ...w, ticketId: { in: tickets.map((t) => t.id) } } }),
    notifyPreferences: db.notifyPreference.findMany({ where: { ...w, userId } }), // bounded: one person's preferences
    connections: db.connection.findMany({ where: { ...w, userId }, select: CONNECTION }), // bounded: one person's connections
    auditEvents: readAll((page) => db.auditEvent.findMany({ where: byOrAboutThem, orderBy: AUDIT_ORDER, ...page }), byId),
    assistTurns: readAll((page) => db.assistTurn.findMany({ where: { ...w, userId }, orderBy: OLDEST_FIRST, ...page }), byId),
    ideaDrafts: Promise.resolve(drafts),
    ideaTurns: db.ideaTurn.findMany({ where: { ...w, draftId: { in: drafts.map((d) => d.id) } } }), // bounded: the turns of one person's drafts
  })]);
  return { company, exportedAt: new Date(), identities, tables };
}

type ExportRequest = {
  kind: "company" | "person"; subjectUserId: string | null; requestedByUserId: string; deliverTo: "person" | "admin"; expiresAt: Date;
};

export async function createExport(companyId: string, a: ExportRequest): Promise<DataExportRow> {
  return getDb().dataExport.create({ data: { companyId, ...a, status: "preparing" }, omit: { file: true } });
}

/** Stores the file and flips the row to ready. Pass the transaction client to make it part of a larger commit. */
export async function markReady(
  companyId: string, id: string, file: Buffer, size: number, expiresAt: Date, client: ExportClient = getDb(),
): Promise<void> {
  const ready = { status: "ready", file: new Uint8Array(file), sizeBytes: size, expiresAt, error: null };
  await client.dataExport.update({ where: { id, companyId }, data: ready });
}

export async function markFailed(companyId: string, id: string, error: string): Promise<void> {
  await getDb().dataExport.updateMany({ where: { id, companyId }, data: { status: "failed", file: null, error: error.slice(0, 300) || "failed" } });
}

/** The company's exports, newest first, without file bytes. */
export function listExports(companyId: string): Promise<DataExportRow[]> {
  const newestFirst = [{ createdAt: "desc" as const }, { id: "desc" as const }];
  return readAll((page) => getDb().dataExport.findMany({ where: { companyId }, omit: { file: true }, orderBy: newestFirst, ...page }), byId);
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
  if (isExpired(row, now)) {
    const dropped = row.file === null && row.status === "expired";
    if (!dropped) await db.dataExport.updateMany({ where: { companyId, id }, data: { file: null, status: "expired" } });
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
export async function markDelivered(
  client: ExportClient, companyId: string, id: string, a: { byUserId: string; note: string | null; at: Date },
): Promise<number> {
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
export const isExpired = (e: { status: string; expiresAt: Date }, now: Date = new Date()): boolean =>
  e.status === "expired" || e.expiresAt.getTime() <= now.getTime();
