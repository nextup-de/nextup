// saveReplies and saveAssignees write a whole batch from admin.sellux.ch at once. What they store and return must be
// what writing the replies and assignees one by one gave: new replies only, skipped tickets that are gone, each
// ticket in the status of its last new reply, the last assignee named for a ticket, and another company untouched.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { TicketReplyMessage } from "@nextup/contracts";
import { EMPTY_SEED } from "@/features/company/empty";
import { toSeedJson } from "@/features/company/parse";
import { getDb } from "@/lib/db/client";
import { saveAssignees, saveReplies } from "@/lib/db/tickets";

const db = getDb();
let companyId = "";
let otherId = "";
const ticket: Record<string, { id: string; number: number }> = {};

async function addTicket(cid: string, number: number, reporterId: string | null) {
  return db.ticket.create({
    data: { companyId: cid, number, reporterId, reporterRole: "member", kind: "bug", impact: "annoying", description: "d", context: {} },
    select: { id: true, number: true },
  });
}

beforeAll(async () => {
  await db.company.deleteMany({ where: { slug: { in: ["eff-tickets", "eff-tickets-2"] } } });
  companyId = (await db.company.create({ data: { slug: "eff-tickets", name: "Eff Tickets", stage: "pilot", seedJson: toSeedJson(EMPTY_SEED) as object } })).id;
  otherId = (await db.company.create({ data: { slug: "eff-tickets-2", name: "Eff Tickets 2", stage: "pilot", seedJson: toSeedJson(EMPTY_SEED) as object } })).id;
  const ann = await db.user.create({ data: { companyId, name: "Ann", email: "ann@eff-tickets.test", role: "member" } });
  ticket.t1 = await addTicket(companyId, 1, ann.id);
  ticket.t2 = await addTicket(companyId, 2, null);
  ticket.t3 = await addTicket(companyId, 3, ann.id);
  ticket.x1 = await addTicket(otherId, 1, null);
  await db.ticketReply.create({ data: { companyId, ticketId: ticket.t3.id, opsReplyId: "r-old", body: "old", status: "in_progress", createdAt: new Date(Date.UTC(2026, 11, 19)) } });
});

afterAll(async () => {
  await db.company.deleteMany({ where: { id: { in: [companyId, otherId] } } });
});

const reply = (id: string, stackTicketId: string, status: TicketReplyMessage["status"], minute: number): TicketReplyMessage => ({
  id, stackTicketId, body: `body ${id}`, status, createdAt: new Date(Date.UTC(2026, 11, 20, 10, minute)).toISOString(),
});

describe("saveReplies", () => {
  it("stores only new replies on this company's tickets and leaves each ticket in its last reply's status", async () => {
    const fresh = await saveReplies(companyId, [
      reply("r1", ticket.t1.id, "in_progress", 1),
      reply("r-old", ticket.t3.id, "closed", 2), // known already: skipped, status not touched
      reply("r2", ticket.t1.id, "fixed", 3),
      reply("r3", "gone-ticket", "fixed", 4), // deleted here since
      reply("r4", ticket.x1.id, "fixed", 5), // another company's ticket
      reply("r5", ticket.t2.id, "closed", 6),
      reply("r5", ticket.t2.id, "closed", 6), // the same reply twice in one batch
    ]);
    expect(fresh.map(({ replyId, ...r }) => ({ ...r, hasId: replyId.length > 0 }))).toEqual([
      { ticketNumber: 1, status: "in_progress", body: "body r1", reporterEmail: "ann@eff-tickets.test", hasId: true },
      { ticketNumber: 1, status: "fixed", body: "body r2", reporterEmail: "ann@eff-tickets.test", hasId: true },
      { ticketNumber: 2, status: "closed", body: "body r5", reporterEmail: null, hasId: true },
    ]);
    const stored = await db.ticketReply.findMany({ where: { companyId }, orderBy: { opsReplyId: "asc" }, select: { id: true, opsReplyId: true, ticketId: true, status: true } });
    expect(stored.map((r) => r.opsReplyId).sort()).toEqual(["r-old", "r1", "r2", "r5"].sort());
    for (const f of fresh) expect(stored.some((s) => s.id === f.replyId)).toBe(true);
    const status = Object.fromEntries((await db.ticket.findMany({ where: { companyId }, select: { number: true, status: true } })).map((t) => [t.number, t.status]));
    expect(status).toEqual({ 1: "fixed", 2: "closed", 3: "new" });
    expect(await db.ticketReply.count({ where: { companyId: otherId } })).toBe(0);
    expect((await db.ticket.findFirstOrThrow({ where: { companyId: otherId, id: ticket.x1.id } })).status).toBe("new");
  });

  it("the same batch again stores nothing and returns nothing", async () => {
    expect(await saveReplies(companyId, [reply("r1", ticket.t1.id, "closed", 1), reply("r5", ticket.t2.id, "new", 6)])).toEqual([]);
    expect(await db.ticketReply.count({ where: { companyId } })).toBe(4);
    expect((await db.ticket.findFirstOrThrow({ where: { companyId, id: ticket.t1.id } })).status).toBe("fixed");
  });

  it("an empty batch is no write", async () => {
    expect(await saveReplies(companyId, [])).toEqual([]);
  });
});

describe("saveAssignees", () => {
  it("sets each ticket to the last assignee named for it, skips tickets of other companies and unknown ones", async () => {
    await saveAssignees(companyId, [
      { stackTicketId: ticket.t1.id, assignee: "kevin" },
      { stackTicketId: ticket.t2.id, assignee: "kevin" },
      { stackTicketId: ticket.t3.id, assignee: "sam" },
      { stackTicketId: ticket.t2.id, assignee: "" }, // named twice: the last one counts
      { stackTicketId: ticket.x1.id, assignee: "kevin" },
      { stackTicketId: "gone-ticket", assignee: "sam" },
    ]);
    const assignee = Object.fromEntries((await db.ticket.findMany({ where: { companyId }, select: { number: true, assignee: true } })).map((t) => [t.number, t.assignee]));
    expect(assignee).toEqual({ 1: "kevin", 2: "", 3: "sam" });
    expect((await db.ticket.findFirstOrThrow({ where: { companyId: otherId, id: ticket.x1.id } })).assignee).toBe("");
  });
});
