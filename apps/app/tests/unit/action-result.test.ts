import { describe, expect, it } from "vitest";
import { dataOrNull, fail, ok, type ActionResult } from "@/server/actions/result";

// The one shape every server action returns (src/server/actions/result.ts).
describe("action result", () => {
  it("ok carries the data, or null when there is none", () => {
    expect(ok()).toEqual({ ok: true, data: null });
    expect(ok({ token: "t" })).toEqual({ ok: true, data: { token: "t" } });
    expect(ok(0)).toEqual({ ok: true, data: 0 });
  });

  it("fail carries the code", () => {
    const refuse = (): ActionResult<{ token: string }> => fail("settingsCompany.forbidden");
    const r = refuse();
    expect(r).toEqual({ ok: false, error: "settingsCompany.forbidden" });
    expect(r.ok ? r.data.token : r.error).toBe("settingsCompany.forbidden");
  });

  it("fail can carry more than the code", () => {
    const refuse = (): ActionResult<null, "invalid", { fields?: Record<string, string> }> => fail("invalid", { fields: { a: "x" } });
    expect(refuse()).toEqual({ ok: false, error: "invalid", fields: { a: "x" } });
    expect(fail("invalid", {})).toEqual({ ok: false, error: "invalid" });
  });

  it("dataOrNull gives the data, or null for a refusal", () => {
    expect(dataOrNull(ok({ id: "d1" }))).toEqual({ id: "d1" });
    expect(dataOrNull(fail("signed-out"))).toBeNull();
  });
});
