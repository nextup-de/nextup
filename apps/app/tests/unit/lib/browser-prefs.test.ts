// What this browser keeps per company: the preferences, the event log and the dev panel's Demo data switch, each under the
// key it always had, so nobody loses a setting.
import { beforeEach, describe, expect, it, vi } from "vitest";

function storage() {
  const items = new Map<string, string>();
  return {
    getItem: (k: string) => items.get(k) ?? null,
    setItem: (k: string, v: string) => { items.set(k, v); },
    removeItem: (k: string) => { items.delete(k); },
  };
}

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal("localStorage", storage());
  vi.stubGlobal("sessionStorage", storage());
});

describe("preferences", () => {
  it("reads what older versions stored, and keeps what a change does not name", async () => {
    localStorage.setItem("nextup.acme.prefs.v1", JSON.stringify({ dept: "OPS", roundCorners: true, dotSpacing: 30 }));
    const { browserPrefs, setPrefs } = await import("@/lib/browser-prefs");
    expect(browserPrefs.get("acme")).toEqual({ dept: "OPS", roundCorners: true, dotSpacing: 30 });
    setPrefs("acme", { dept: "PRD" });
    expect(JSON.parse(localStorage.getItem("nextup.acme.prefs.v1") ?? "{}")).toEqual({ dept: "PRD", roundCorners: true, dotSpacing: 30 });
  });

  it("moves the keys of the product's old name over once", async () => {
    localStorage.setItem("nexthub.acme.prefs.v1", JSON.stringify({ dept: "OPS" }));
    const { browserPrefs } = await import("@/lib/browser-prefs");
    expect(browserPrefs.get("acme").dept).toBe("OPS");
    expect(localStorage.getItem("nexthub.acme.prefs.v1")).toBeNull();
    expect(localStorage.getItem("nextup.acme.prefs.v1")).not.toBeNull();
  });

  it("log out clears them and leaves the event log", async () => {
    const { browserPrefs, clearPrefs, setPrefs } = await import("@/lib/browser-prefs");
    const { localLog, updateLog } = await import("@/lib/local-log");
    updateLog("acme", (log) => ({ ...log, day: 3 }));
    setPrefs("acme", { dept: "OPS" });
    clearPrefs("acme");
    expect(browserPrefs.get("acme")).toEqual({});
    expect(localStorage.getItem("nextup.acme.prefs.v1")).toBeNull();
    expect(localLog.get("acme").day).toBe(3);
    expect(JSON.parse(localStorage.getItem("nextup.acme.log.v1") ?? "{}").day).toBe(3);
  });
});

describe("Demo data switch", () => {
  it("is unset at first, holds for the tab and stays out of localStorage", async () => {
    const { demoSwitch, setDemoSwitch } = await import("@/components/demo/demo-switch");
    expect(demoSwitch.get("acme")).toBeUndefined();
    setDemoSwitch("acme", true);
    expect(demoSwitch.get("acme")).toBe(true);
    expect(sessionStorage.getItem("nextup.acme.demo.v1")).toBe("1");
    expect(localStorage.getItem("nextup.acme.prefs.v1")).toBeNull();
    // a new page load in the same tab reads it again
    vi.resetModules();
    expect((await import("@/components/demo/demo-switch")).demoSwitch.get("acme")).toBe(true);
  });

  it("ignores a value older versions kept in localStorage, and a new tab starts unset", async () => {
    localStorage.setItem("nextup.acme.prefs.v1", JSON.stringify({ demo: true, dept: "OPS" }));
    expect((await import("@/components/demo/demo-switch")).demoSwitch.get("acme")).toBeUndefined();
    expect((await import("@/lib/browser-prefs")).browserPrefs.get("acme").dept).toBe("OPS");
  });

  it("log out clears it", async () => {
    const { clearDemoSwitch, demoSwitch, setDemoSwitch } = await import("@/components/demo/demo-switch");
    setDemoSwitch("acme", true);
    clearDemoSwitch("acme");
    expect(sessionStorage.getItem("nextup.acme.demo.v1")).toBeNull();
    expect(demoSwitch.get("acme")).toBeUndefined();
  });
});
