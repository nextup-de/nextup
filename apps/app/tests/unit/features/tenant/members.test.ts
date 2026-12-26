// Settings -> Members: who may be added, whose role may change. Pure - no database.
import { describe, expect, it } from "vitest";
import { reactivateProblem, roleChangeProblem, validateNewMember, type Member } from "@/features/tenant/members";
import { createT } from "@/i18n";

const t = createT("en");

const people: Member[] = [
  { id: "m1", name: "P. Meier", email: "p.meier@globex.test", role: "manager" },
  { id: "l1", name: "K. Braun", email: "k.braun@globex.test", role: "leader" },
  { id: "e1", name: "S. Wolf", email: "s.wolf@globex.test", role: "member" },
];

describe("validateNewMember", () => {
  it("accepts a new person", () => {
    expect(validateNewMember({ name: "A. Novak", email: "a.novak@globex.test", role: "member" }, people, t)).toEqual([]);
  });

  it("refuses an email already in the company, ignoring case", () => {
    expect(validateNewMember({ name: "Other", email: "K.Braun@globex.test", role: "member" }, people, t)).toHaveLength(1);
  });

  it("needs a name, a real address and a known role", () => {
    const problems = validateNewMember({ name: " ", email: "nope", role: "owner" as Member["role"] }, people, t);
    expect(problems).toHaveLength(3);
  });
});

describe("roleChangeProblem", () => {
  it("lets a manager promote a member", () => {
    expect(roleChangeProblem(people, "m1", "e1", "leader", t)).toBeNull();
  });

  it("is a no-op, not an error, when the role does not change", () => {
    expect(roleChangeProblem(people, "m1", "m1", "manager", t)).toBeNull();
  });

  it("stops a manager changing their own role", () => {
    const two = [...people, { id: "m2", name: "R. Lang", email: "r.lang@globex.test", role: "manager" as const }];
    expect(roleChangeProblem(two, "m1", "m1", "member", t)).toMatch(/own role/);
  });

  it("never leaves the company without a manager", () => {
    // Only reachable through another manager in theory, but the rule holds on its own.
    expect(roleChangeProblem(people, "x", "m1", "leader", t)).toMatch(/only manager/);
  });

  it("refuses an unknown role or person", () => {
    expect(roleChangeProblem(people, "m1", "e1", "owner", t)).not.toBeNull();
    expect(roleChangeProblem(people, "m1", "nobody", "leader", t)).not.toBeNull();
  });
});

describe("reactivateProblem", () => {
  it("lets an inactive person back in, never oneself or someone active", () => {
    expect(reactivateProblem({ name: "Mira", active: false }, false, t)).toBeNull();
    expect(reactivateProblem({ name: "Mira", active: true }, false, t)).toBe("Mira is active already.");
    expect(reactivateProblem({ name: "Mira", active: false }, true, t)).toBeTruthy();
    expect(reactivateProblem(null, false, t)).toBe("No such person in this company.");
  });
});

it("answers in the reader's language", () => {
  const de = createT("de");
  expect(roleChangeProblem(people, "x", "m1", "leader", de)).toBe("Das ist der einzige Manager. Machen Sie zuerst jemand anderen zum Manager.");
  expect(validateNewMember({ name: "Other", email: "nope", role: "member" }, people, de)).toEqual(["„nope“ ist keine E-Mail-Adresse."]);
  expect(reactivateProblem({ name: "Mira", active: true }, false, de)).toBe("Mira ist bereits aktiv.");
});
