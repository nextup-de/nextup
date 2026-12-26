// Whose rows a write changes (lib/db/scope.ts companyOfWrite): one company only when the arguments say so plainly, else null, which forgets
// what is kept of everybody.
import { describe, expect, it } from "vitest";
import { companyOfWrite } from "@/lib/db/scope";

const of = (operation: string, args: unknown, model = "User") => companyOfWrite(model, operation, args);

describe("companyOfWrite", () => {
  it("reads the company from where, a compound unique, the rows and a connect", () => {
    expect(of("update", { where: { id: "u", companyId: "a" }, data: { role: "member" } })).toBe("a");
    expect(of("updateMany", { where: { companyId: "a" }, data: {} })).toBe("a");
    expect(of("deleteMany", { where: { companyId: "a", key: { in: ["x"] } } }, "CompanyRule")).toBe("a");
    expect(of("update", { where: { companyId_email: { companyId: "a", email: "e" } }, data: {} })).toBe("a");
    expect(of("create", { data: { companyId: "a" } })).toBe("a");
    expect(of("createMany", { data: [{ companyId: "a" }, { companyId: "a" }] })).toBe("a");
    expect(of("create", { data: { company: { connect: { id: "a" } } } })).toBe("a");
    expect(of("upsert", { where: { companyId: "a" }, create: { companyId: "a" }, update: {} }, "CompanyConfig")).toBe("a");
    expect(of("update", { where: { id: "a" }, data: { stage: "pilot" } }, "Company")).toBe("a");
  });

  it("says null when it is more than one company, or not clear which", () => {
    expect(of("deleteMany", {})).toBeNull();
    expect(of("updateMany", { where: { companyId: { in: ["a", "b"] } }, data: {} })).toBeNull();
    expect(of("updateMany", { where: { AND: [{ companyId: "a" }] }, data: {} })).toBeNull();
    expect(of("createMany", { data: [{ companyId: "a" }, { companyId: "b" }] })).toBeNull();
    expect(of("createMany", { data: [] })).toBeNull();
    expect(of("create", { data: { company: { create: { slug: "new" } } } })).toBeNull();
    expect(of("update", { where: { id: "u", companyId: "a" }, data: { companyId: "b" } })).toBeNull();
    expect(of("update", { where: { id: "u", companyId: "a" }, data: { company: { connect: { id: "b" } } } })).toBeNull();
    expect(of("create", { data: { id: "a", slug: "a" } }, "Company")).toBeNull();
    expect(of("update", { where: { slug: "a" }, data: {} }, "Company")).toBeNull();
    expect(of("deleteMany", { where: { id: { in: ["a"] } } }, "Company")).toBeNull();
  });
});
