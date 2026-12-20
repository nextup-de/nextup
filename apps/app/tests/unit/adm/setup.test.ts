import { describe, expect, it } from "vitest";
import { setupStep } from "@/features/settings/sections";
import { en } from "@/i18n/en";
import { de } from "@/i18n/de";

const none = { named: false, units: 0, seats: 0, routes: 0, members: 1 };

describe("ADM setup steps", () => {
  it("starts at company until the name is set, then units", () => {
    expect(setupStep(none)).toBe("company");
    expect(setupStep({ ...none, named: true })).toBe("units");
  });

  it("asks for a seat after units, a route after a seat", () => {
    expect(setupStep({ ...none, named: true, units: 1 })).toBe("roles");
    expect(setupStep({ ...none, named: true, units: 1, seats: 1 })).toBe("routes");
  });

  it("asks for a second member while the admin is alone, then is done", () => {
    const c = { named: true, units: 1, seats: 1, routes: 1, members: 1 };
    expect(setupStep(c)).toBe("members");
    expect(setupStep({ ...c, members: 2 })).toBe("done");
  });

  it("has the wizard strings in both catalogs", () => {
    const keys = Object.keys(en.settingsSetup);
    expect(keys).toContain("stepMembers");
    expect(Object.keys(de.settingsSetup).sort()).toEqual([...keys].sort());
  });
});
