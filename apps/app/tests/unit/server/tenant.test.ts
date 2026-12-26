// The company without its people, and its people apart (server/tenant.ts). The names are what the redaction takes out of a text before a
// model gets it, so a company out of Postgres whose people cannot be read stops the call; it never gets the demo's people or none.
import { expect, it, vi } from "vitest";

const reads = vi.hoisted(() => ({ people: vi.fn(async () => { throw new Error("Can't reach database server"); }) }));
vi.mock("@/lib/db/companies", async (original) => ({ ...(await original<typeof import("@/lib/db/companies")>()), companyPeople: reads.people, companyPerson: reads.people }));

import { findTenant, findTenantByEmail, peopleOf, personOf } from "@/server/tenant";

it("the demo company comes without its people, and they come from the built-in table", async () => {
  const acme = (await findTenant("acme"))!;
  expect(acme.name).toBe("Acme Maschinenbau GmbH");
  expect(acme).not.toHaveProperty("users");
  expect(await findTenantByEmail("someone@acme.example")).toEqual(acme);
  const people = await peopleOf(acme);
  expect(people.map((u) => u.name)).toContain("T. Vogel");
  expect(await personOf(acme, people[0].id)).toEqual(people[0]);
  expect(await personOf(acme, "nobody")).toBeNull();
  expect(reads.people).not.toHaveBeenCalled();
});

it("a stored company whose people cannot be read is an error, also under a demo slug", async () => {
  const stored = { ...(await findTenant("acme"))!, id: "co_1" };
  await expect(peopleOf(stored)).rejects.toThrow();
  await expect(personOf(stored, "u1")).rejects.toThrow();
});
