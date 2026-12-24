// savePilotReportRecipientsAction writes the recipient list with one insert and one switch instead of an upsert per
// person. Afterwards exactly the wanted managers are on: one with no row gets one, one whose row was off is switched
// on, one already on stays on, one no longer wanted is switched off; an empty list switches everyone off.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Viewer } from "@/features/auth/session";
import { EMPTY_SEED } from "@/features/company/empty";
import { toSeedJson } from "@/features/company/parse";

let viewer: Viewer | null = null;
vi.mock("@/features/auth/session", () => ({ getViewerFor: vi.fn(async (slug: string) => (viewer && viewer.companySlug === slug ? viewer : null)) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { getDb } from "@/lib/db/client";
import { savePilotReportRecipientsAction } from "@/server/actions/settings/pilot-report";

const db = getDb();
const SLUG = "pilot-recipients-batch";
let companyId = "";
const id: Record<string, string> = {};

beforeAll(async () => {
  await db.company.deleteMany({ where: { slug: SLUG } });
  companyId = (await db.company.create({ data: { slug: SLUG, name: "Recipients", stage: "pilot", seedJson: toSeedJson(EMPTY_SEED) as object } })).id;
  for (const [key, on] of [["admin", null], ["was-on", true], ["was-off", false], ["no-row", null], ["dropped", true]] as const) {
    id[key] = (await db.user.create({ data: { companyId, name: key, email: `${key}@recipients.test`, role: "manager" }, select: { id: true } })).id;
    if (on !== null) await db.notifyPreference.create({ data: { companyId, userId: id[key], template: "pilot.report", on } });
  }
  viewer = { userId: id.admin, companyId, companySlug: SLUG, role: "manager" } as Viewer;
});

afterAll(async () => {
  await db.company.deleteMany({ where: { id: companyId } });
});

const onNow = async () =>
  (await db.notifyPreference.findMany({ where: { companyId, template: "pilot.report", on: true }, select: { userId: true } })).map((r) => r.userId).sort();

const save = (userIds: string[]) => {
  const form = new FormData();
  form.set("slug", SLUG);
  for (const u of userIds) form.append("userId", u);
  return savePilotReportRecipientsAction(null, form);
};

describe("savePilotReportRecipientsAction", () => {
  it("leaves exactly the wanted managers on", async () => {
    expect(await save([id["was-on"], id["was-off"], id["no-row"]])).toEqual({ ok: true, data: null });
    expect(await onNow()).toEqual([id["was-on"], id["was-off"], id["no-row"]].sort());
    expect(await db.notifyPreference.count({ where: { companyId, template: "pilot.report" } })).toBe(4);
  });

  it("switches everyone off for an empty list", async () => {
    expect(await save([])).toEqual({ ok: true, data: null });
    expect(await onNow()).toEqual([]);
  });
});
