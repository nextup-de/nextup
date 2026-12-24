// runDigests and runPilotReports read the settings, people and preferences of all companies due at once, and take a
// person's language from their own row and the company's default instead of a lookup a person. What they write must
// be what one company at a time wrote: each company's rows go to its own people only, in their language.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { usersOfRole } from "@/features/auth/identity";
import { stampEvent } from "@/features/cases/stamp";
import { DEFAULT_CALENDAR } from "@/features/clock";
import { EMPTY_SEED } from "@/features/company/empty";
import { templateWrites } from "@/features/demo/content";
import { toSeedJson } from "@/features/company/parse";
import { saveCalendar } from "@/lib/db/calendar";
import { getDb } from "@/lib/db/client";
import { companySeed } from "@/lib/db/companies";
import { appendEventRow } from "@/lib/db/events";
import { setPref } from "@/lib/db/notify-prefs";
import { writeStructure } from "@/lib/db/structure-writes";
import { bindDemoCompany } from "@/server/demo-identity";
import { runDigests } from "@/server/notify/digest";
import { runPilotReports } from "@/server/notify/pilot-report";

const db = getDb();
const MON_0705 = new Date("2026-05-04T07:05:00+02:00");
const MONDAY = new Date("2026-11-09T08:00:00+01:00");
const DIGEST = ["nb-dg-a", "nb-dg-b"];
const PILOT = ["nb-pr-a", "nb-pr-b"];

/** A company with one case on the desk of `ownerId`, whose owner switched the digest on. */
async function digestCompany(slug: string, defaultLocale: string | null): Promise<{ id: string; ownerId: string }> {
  const writes = templateWrites("demo", () => crypto.randomUUID());
  const person = (name: string, role: string, handle?: string) => ({
    name, email: name.replace(/\W+/g, "").toLowerCase() + `@${slug}.example`, role, dept: "", ini: "XX", handle: handle ?? null,
  });
  const c = await db.company.create({
    data: {
      slug, name: slug, stage: "pilot", demoDay: 0, seedJson: toSeedJson(writes.seedJson) as object,
      users: { create: [person("B. Hartmann", "manager"), person("T. Vogel", "leader"), person("J. Schmidt", "member", "Anonymous #4471")] },
    },
  });
  await writeStructure(c.id, writes, "test");
  await bindDemoCompany(c.id);
  await db.companyConfig.create({ data: { companyId: c.id, notifications: true, defaultLocale } });
  await saveCalendar(c.id, { ...DEFAULT_CALENDAR, region: "DE" });
  const raiser = (await db.user.findFirstOrThrow({ where: { companyId: c.id, name: "J. Schmidt" } })).id;
  const seed = await companySeed({ id: c.id, seedJson: c.seedJson, stage: "pilot" });
  let routeId = "";
  let ownerId = "";
  for (const r of seed.routes) {
    const seat = seed.seats.find((s) => s.id === r.ownerSeatId);
    const holders = seat ? usersOfRole(seed.seats, seat.roleId).filter((u) => u !== raiser) : [];
    if (holders.length) { routeId = r.id; ownerId = holders[0]; break; }
  }
  const payload = stampEvent("case.raised", { title: "Scanner broken", body: "It does not read.", routeId, kind: "problem" }, seed);
  expect((await appendEventRow(c.id, { id: `${slug}-raised`, day: 0, type: "case.raised", actor: "Anonymous #4471", targetId: `${slug}-case`, payload }, { actorUserId: raiser })).ok).toBe(true);
  await setPref(c.id, ownerId, "digest", true);
  return { id: c.id, ownerId };
}

/** A pilot company since 28 Oct with a chosen active manager, an inactive chosen one and a member. */
async function pilotCompany(slug: string, defaultLocale: string | null, managerLocale: string | null): Promise<{ id: string; chosen: string }> {
  const c = await db.company.create({ data: { slug, name: `Co ${slug}`, stage: "pilot", seedJson: toSeedJson(EMPTY_SEED) as object } });
  await db.companyConfig.create({ data: { companyId: c.id, notifications: true, defaultLocale } });
  await db.auditEvent.create({
    data: { companyId: c.id, at: new Date("2026-10-28T09:00:00+01:00"), actorKind: "platform", action: "audit.company.stage", targetKind: "company", targetId: c.id, changes: { stage: { before: "sandbox", after: "pilot" } }, source: "platform" },
  });
  const user = async (key: string, role: string, active: boolean, locale: string | null) => {
    const id = (await db.user.create({ data: { companyId: c.id, name: key, email: `${key}@${slug}.example`, role, active, locale }, select: { id: true } })).id;
    await db.notifyPreference.create({ data: { companyId: c.id, userId: id, template: "pilot.report", on: true } });
    return id;
  };
  const chosen = await user("chosen", "manager", true, managerLocale);
  await user("gone", "manager", false, null);
  await user("member", "member", true, null);
  return { id: c.id, chosen };
}

const rowsOf = (companyId: string, template: string) =>
  db.outboxMessage.findMany({ where: { companyId, template }, orderBy: [{ key: "asc" }, { channel: "asc" }], select: { key: true, channel: true, status: true, recipientUserId: true, address: true, locale: true, subject: true, text: true } });

beforeAll(async () => {
  await db.company.deleteMany({ where: { slug: { in: [...DIGEST, ...PILOT] } } });
}, 60_000);

afterAll(async () => {
  await db.company.deleteMany({ where: { slug: { in: [...DIGEST, ...PILOT] } } });
});

describe("runDigests over several companies", () => {
  it("writes each company's digest to its own owner, in the company's default language when the person has none", async () => {
    const a = await digestCompany(DIGEST[0], null);
    const b = await digestCompany(DIGEST[1], "de");
    await runDigests(MON_0705);
    const [ra, rb] = [await rowsOf(a.id, "digest"), await rowsOf(b.id, "digest")];
    expect(ra.map((r) => r.channel).sort()).toEqual(["inapp", "mail"]);
    expect(rb.map((r) => r.channel).sort()).toEqual(["inapp", "mail"]);
    expect(ra.every((r) => r.recipientUserId === a.ownerId && r.locale === "en")).toBe(true);
    expect(rb.every((r) => r.recipientUserId === b.ownerId && r.locale === "de")).toBe(true);
    expect(rb.find((r) => r.channel === "mail")?.subject).toBe("Ihre NextUp-Zusammenfassung");
    expect(rb.find((r) => r.channel === "mail")?.text).toContain(`/${DIGEST[1]}/inbox`);
  });
});

describe("runPilotReports over several companies", () => {
  it("writes for all due companies at once what a run per company writes", async () => {
    const a = await pilotCompany(PILOT[0], null, "de");
    const b = await pilotCompany(PILOT[1], "de", null);
    await runPilotReports(MONDAY);
    const together = [await rowsOf(a.id, "pilot.report"), await rowsOf(b.id, "pilot.report")];
    expect(together[0].map((r) => [r.recipientUserId, r.locale])).toEqual([[a.chosen, "de"]]);
    expect(together[1].map((r) => [r.recipientUserId, r.locale])).toEqual([[b.chosen, "de"]]);

    await db.outboxMessage.deleteMany({ where: { companyId: { in: [a.id, b.id] }, template: "pilot.report" } });
    await runPilotReports(MONDAY, PILOT[0]);
    await runPilotReports(MONDAY, PILOT[1]);
    expect([await rowsOf(a.id, "pilot.report"), await rowsOf(b.id, "pilot.report")]).toEqual(together);
  });
});
