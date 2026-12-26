import { describe, expect, it } from "vitest";
import { catalogIssues, inlineStrings } from "./inline";

const OWNED = [
  "src/components/shell/{Ground,InputSheet,LoopSheets,MainNav,NavSearch,ProfileMenu,SectionTabs,ShellSkeleton,SimpleShell}.tsx",
  "src/components/{auth,profile,settings,report,ui}/**/*.{ts,tsx}",
  "src/components/demo/{StaticDemo,DemoRaise}.tsx", // the rest of the folder is the presenter's tools, English only
  "src/app/{[company],demo,(auth)}/**/*.{ts,tsx}",
  "src/app/page.tsx",
];

describe("LNG strings shell", () => {
  it("has no inline user-facing string in the owned source files", async () => {
    expect(await inlineStrings(OWNED)).toEqual([]);
  }, 120_000);
  it("has complete namespaces", () => {
    for (const ns of ["shell", "auth", "profile", "settings", "report", "demo"]) expect(catalogIssues(ns)).toEqual([]);
  });
});
