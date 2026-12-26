// Where a page sits in the shell and which place of the bar it lights (components/shell/shellPlace.ts).
import { describe, expect, it, vi } from "vitest";
import { litPlaces, shellPlace } from "@/components/shell/shellPlace";
import type { Look } from "@/components/workspace/types";

const home = vi.hoisted(() => ({ of: "inbox" as "inbox" | "mine" }));
vi.mock("@/components/workspace/derive", () => ({ ideaHomeOf: () => home.of }));

const look = (projects: boolean, role = "leader") =>
  ({ tenant: { prefix: "/acme" }, role, serverMode: false, flag: (k: string) => (k === "projects" ? projects : true) }) as unknown as Look;
const place = (path: string, projects = true, role = "leader") => shellPlace(look(projects, role), "/acme" + path);
const lit = (path: string, { projects = true, role = "leader", progress = false } = {}) =>
  [...litPlaces(place(path, projects, role), path, progress)].sort();

describe("shellPlace", () => {
  it("puts an open project and the project tabs beside the projects sidebar", () => {
    expect(place("/projects/p1")).toMatchObject({ inProjects: true, projectId: "p1", sideArea: null });
    expect(place("/projects")).toMatchObject({ inProjects: true, projectsArea: "overview", projectId: null });
    expect(place("/projects/p1", false)).toMatchObject({ projectId: null });
  });

  it("puts an idea's page in the Inbox's side view, or under Mine for a raiser without an Inbox", () => {
    home.of = "inbox";
    for (const path of ["/cases/c1", "/idea"]) {
      expect(place(path)).toMatchObject({ ideaHome: "inbox", inProjects: false, sideArea: { section: "inbox", tab: "inbox" } });
    }
    home.of = "mine";
    expect(place("/cases/c1")).toMatchObject({ ideaHome: "mine", sideArea: { section: "ideas", tab: "mine" } });
    expect(place("/cases/c1", false)).toMatchObject({ ideaHome: null, sideArea: null });
  });

  it("does not wrap the raise page in a second side view", () => {
    expect(place("/raise")).toMatchObject({ area: { section: "ideas" }, ownSide: true, sideArea: null });
    expect(place("/inbox")).toMatchObject({ ownSide: false, sideArea: { section: "inbox" } });
  });
});

describe("litPlaces", () => {
  it("lights the place an idea's page belongs to", () => {
    home.of = "inbox";
    expect(lit("/cases/c1")).toEqual(["/inbox"]);
    home.of = "mine";
    expect(lit("/cases/c1")).toEqual(["/raise"]);
    expect(lit("/cases/c1", { role: "member", progress: true })).toEqual(["/ideas"]);
    expect(lit("/cases/c1", { projects: false })).toEqual(["/overview", "/projects"]);
  });

  it("lights Progress, not Raise, on a member's own ideas", () => {
    expect(lit("/ideas", { role: "member", progress: true })).toEqual([]);
    expect(lit("/ideas", { role: "leader" })).toEqual(["/raise"]);
  });
});
