// Plan INB, INB-D2 (decision D3): one inbox page for every role at /inbox.
import { describe, expect, it } from "vitest";
import { NAV, NAV_SIMPLE, navFor, visibleSimpleNav } from "@/config/nav";
import { canAccess, ROLE_ACCESS, ROLE_HOME, ROLES } from "@/config/roles";

const on = () => true;
const hrefs = (role: (typeof ROLES)[number], inbox: number) => visibleSimpleNav(role, on, { inbox, decisions: 0 }).map((n) => n.href);

describe("INB nav", () => {
  it("the leader lands on /inbox; the manager and the member keep their homes", () => {
    expect(ROLE_HOME).toEqual({ manager: "/dashboard", leader: "/inbox", member: "/raise" });
  });

  it("/inbox is open to every role and has no access entry; /leader stays as it was", () => {
    expect(Object.keys(ROLE_ACCESS)).not.toContain("/inbox");
    for (const role of ROLES) {
      expect(canAccess(role, "/inbox")).toBe(true);
      expect(canAccess(role, "/inbox/anything")).toBe(true);
    }
    expect(canAccess("leader", "/leader")).toBe(true);
    expect(canAccess("manager", "/leader")).toBe(true);
    expect(canAccess("member", "/leader")).toBe(false);
  });

  it("every Inbox entry of the rail and the simple nav points to /inbox", () => {
    const entries = [...NAV, ...Object.values(NAV_SIMPLE).flat()].filter((n) => n.label === "Inbox");
    expect(entries.length).toBe(1 + 3); // the rail, and the member's, leader's and manager's simple bar
    expect(entries.map((n) => n.href)).toEqual(["/inbox", "/inbox", "/inbox", "/inbox"]);
    expect([...NAV, ...Object.values(NAV_SIMPLE).flat()].some((n) => n.href === "/leader")).toBe(false);
    for (const role of ["leader", "manager"] as const) expect(navFor(role).map((n) => n.href)).toContain("/inbox");
    expect(navFor("member").map((n) => n.href)).not.toContain("/inbox");
  });

  it("leader and manager see Inbox in the simple nav with or without items, counting the inbox", () => {
    for (const role of ["leader", "manager"] as const) {
      expect(hrefs(role, 0)).toContain("/inbox");
      expect(hrefs(role, 5)).toContain("/inbox");
      expect(NAV_SIMPLE[role].find((n) => n.href === "/inbox")?.count).toBe("inbox");
    }
  });

  // Kevin, 30 Nov 2026 (nextup#1046): a member's Inbox is in the bar while something waits for them (a step asked of them), with its count.
  it("a member's bar is Raise, Progress, Projects, Explore, with the Inbox while something waits; a leader's Raise, Inbox, Projects, Explore", () => {
    expect(hrefs("member", 0)).toEqual(["/raise", "/ideas", "/projects", "/feed"]);
    expect(hrefs("member", 3)).toEqual(["/raise", "/ideas", "/inbox", "/projects", "/feed"]);
    expect(visibleSimpleNav("member", on, { inbox: 0, decisions: 0 }).map((n) => n.label)).toEqual(["Raise", "Progress", "Projects", "Explore"]);
    // An idea the member follows keeps the Inbox in the bar, for its Following tab (Kevin, 1 Dec 2026).
    expect(visibleSimpleNav("member", on, { inbox: 0, decisions: 0, following: 1 }).map((n) => n.label)).toEqual(["Raise", "Progress", "Inbox", "Projects", "Explore"]);
    expect(visibleSimpleNav("leader", on, { inbox: 0, decisions: 0 }).map((n) => n.label)).toEqual(["Raise", "Inbox", "Projects", "Explore"]);
  });

  it("only items that say hideWhenEmpty can disappear for lack of a count", () => {
    for (const role of ROLES) {
      const hidden = NAV_SIMPLE[role].filter((n) => n.hideWhenEmpty).map((n) => n.href);
      expect(hidden).toEqual(role === "member" ? ["/inbox"] : []);
      const shown = visibleSimpleNav(role, on, { inbox: 0, decisions: 0 }).map((n) => n.href);
      for (const n of NAV_SIMPLE[role].filter((x) => !x.hideWhenEmpty && (!x.unlessFlag))) expect(shown).toContain(n.href);
    }
  });
});
