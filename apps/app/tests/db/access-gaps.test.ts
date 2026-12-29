// Three ways round the rule who may open a case (review of 27 Dec 2026): a token that writes to a private idea, an event of the
// wrong form through the API, and an access row that stays behind its log.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/[company]/events/route";
import { toSeedJson } from "@/features/company/parse";
import { SEED } from "@/features/demo/seed";
import { getDb } from "@/lib/db/client";
import { appendEventRow } from "@/lib/db/events";
import { projectCases, repairProjections } from "@/lib/db/projections/case-view";
import * as views from "@/lib/db/projections/case-view";
import { settleViews } from "@/lib/db/projections/refresh";
import { createToken } from "@/lib/db/tokens";

const db = getDb();
const SLUG = "access-gaps";
const ids = { company: "", raiser: "", mate: "", seat: "" };
let token = "";

const raise = (id: string, extra: Record<string, unknown> = {}) => appendEventRow(
  ids.company,
  { id: crypto.randomUUID(), day: 0, type: "case.raised", actor: "Raiser", targetId: id, payload: { title: id, body: "b", routeId: null, assignee: "Desk", kind: "problem", ...extra } },
  { actorUserId: ids.raiser },
);
async function post(type: string, target: string, payload: Record<string, unknown>) {
  const body = JSON.stringify({ type, target, payload });
  const request = new Request(`http://x/api/${SLUG}/events`, { method: "POST", body, headers: { authorization: `Bearer ${token}`, "content-type": "application/json" } });
  const res = (await POST(request, { params: Promise.resolve({ company: SLUG }) }))!;
  return { status: res.status, body: (await res.json()) as unknown };
}
const eventsOf = (targetId: string) => db.caseEvent.count({ where: { companyId: ids.company, targetId } });
const rowOf = (caseId: string) => db.caseView.findUniqueOrThrow({ where: { companyId_caseId: { companyId: ids.company, caseId } } });
const handOver = () => ({ to: "Desk", toRoleHolderId: ids.seat, why: "The right desk for this" });

beforeAll(async () => {
  await db.company.deleteMany({ where: { slug: SLUG } });
  ids.company = (await db.company.create({ data: { slug: SLUG, name: "Gaps", stage: "pilot", seedJson: toSeedJson(SEED) as object } })).id;
  const user = async (name: string) => (await db.user.create({ data: { companyId: ids.company, name, email: name + "@gaps.example", role: "member", dept: "" } })).id;
  ids.raiser = await user("Raiser");
  ids.mate = await user("Mate");
  const unit = await db.orgUnit.create({ data: { companyId: ids.company, key: "QUA", name: "Quality" } });
  const role = await db.orgRole.create({ data: { companyId: ids.company, orgUnitId: unit.id, title: "Lead" } });
  ids.seat = (await db.orgRoleHolder.create({ data: { companyId: ids.company, roleId: role.id, name: "Mate", userId: ids.mate } })).id;
  token = await createToken(ids.company, "writer", ["events:write"]);
  await raise("c-open", { visibility: "everyone" });
  await raise("c-private", { visibility: "private" });
  await raise("c-picked", { visibility: "custom", seenBy: [], seenByUserIds: [], seenByUnitIds: [] });
});
afterAll(async () => {
  await db.company.deleteMany({ where: { slug: SLUG } });
  await db.$disconnect();
});

describe("a token that may write events", () => {
  it("cannot hand a private or picked idea to a desk, and is told no more than for an idea that is not there", async () => {
    const before = (await rowOf("c-private")).accessKeys;
    const unknown = await post("case.handed", "c-nope", handOver());
    expect(unknown).toEqual({ status: 409, body: { error: "No such case." } });
    expect(await post("case.handed", "c-private", handOver())).toEqual(unknown);
    expect(await post("case.commented", "c-picked", { text: "hi" })).toEqual(unknown);
    expect((await rowOf("c-private")).accessKeys).toEqual(before);
    expect([await eventsOf("c-private"), await eventsOf("c-picked"), await eventsOf("c-nope")]).toEqual([1, 1, 0]);
  });

  it("can still write to an open idea, and only to a desk of the company", async () => {
    expect((await post("case.handed", "c-open", { ...handOver(), toRoleHolderId: "seat-of-nobody" })).status).toBe(409);
    expect((await post("case.handed", "c-open", handOver())).status).toBe(200);
    expect((await post("case.commented", "c-open", { text: "hi" })).status).toBe(200);
  });

  it("cannot store a field of the wrong form", async () => {
    const before = await eventsOf("c-open");
    expect((await post("case.commented", "c-open", { text: "hi", title: 7 })).status).toBe(409);
    expect(await eventsOf("c-open")).toBe(before);
  });
});

describe("an access row behind its log", () => {
  it("is tried again when the write fails, and settled by the next round", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const write = vi.spyOn(views, "projectCases").mockRejectedValue(new Error("gone"));
    await raise("c-late");
    expect(write).toHaveBeenCalledTimes(2);
    expect(await db.caseView.count({ where: { companyId: ids.company, caseId: "c-late" } })).toBe(0);
    write.mockRestore();
    error.mockRestore();
    await settleViews();
    expect((await rowOf("c-late")).accessKeys).toContain("u:" + ids.raiser);
  });

  it("is found and written anew, and only that one", async () => {
    await repairProjections(ids.company); // the seed's own cases have no rows yet
    const good = await rowOf("c-open");
    await db.caseView.update({ where: { companyId_caseId: { companyId: ids.company, caseId: "c-private" } }, data: { accessKeys: ["all"] } });
    expect(await repairProjections(ids.company)).toEqual(["c-private"]);
    expect((await rowOf("c-private")).accessKeys).toEqual(["u:" + ids.raiser]);
    expect((await rowOf("c-open")).updatedAt).toEqual(good.updatedAt);
    expect(await repairProjections(ids.company)).toEqual([]);
  });

  it("never goes back: many writes at once end at the last event", async () => {
    const written = await Promise.all(Array.from({ length: 12 }, (_, i) => appendEventRow(
      ids.company, { id: crypto.randomUUID(), day: 0, type: "case.commented", actor: "Raiser", targetId: "c-open", payload: { text: "n" + i } }, { actorUserId: ids.raiser },
    )));
    expect(written.filter((r) => !r.ok)).toEqual([]); // more at once than the pool has connections
    const { _max } = await db.caseEvent.aggregate({ where: { companyId: ids.company, targetId: "c-open" }, _max: { seq: true } });
    expect((await rowOf("c-open")).lastSeq).toBe(_max.seq);
    await projectCases(ids.company, ["c-open"]);
    expect((await rowOf("c-open")).lastSeq).toBe(_max.seq);
  });
});
