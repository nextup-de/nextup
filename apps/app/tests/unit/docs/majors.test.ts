// The monthly list of packages a major version behind (ops/majors.mjs), and that CI tests on the Node version the app runs on.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { repoRoot } from "./register";

type Version = { current?: string; wanted: string; latest: string };
type Row = { name: string; have: string; latest: string };
type Majors = { majorsBehind(outdated: Record<string, Version | Version[]>): Row[]; asMarkdown(rows: Row[]): string };

const load = async () => (await import(/* @vite-ignore */ pathToFileURL(path.join(repoRoot(), "ops", "majors.mjs")).href)) as Majors;
const at = (current: string, latest: string): Version => ({ current, wanted: current, latest });

describe("packages a major version behind", () => {
  it("lists majors, and for 0.x the minor; never a smaller step", async () => {
    const { majorsBehind } = await load();
    const rows = majorsBehind({ z: at("7.10.1", "8.0.1"), small: at("7.10.1", "7.11.0"), a: at("0.36.0", "0.37.0"), zero: at("0.36.0", "1.0.0"), patch: at("0.36.0", "0.36.4") });
    expect(rows.map((r) => r.name)).toEqual(["a", "z", "zero"]);
  });

  it("reads a package several workspaces use, and one that is not installed", async () => {
    const { majorsBehind } = await load();
    expect(majorsBehind({ two: [at("1.0.0", "2.0.0"), at("1.0.0", "2.0.0")], none: { wanted: "1.2.0", latest: "3.0.0" } }))
      .toEqual([{ name: "none", have: "1.2.0", latest: "3.0.0" }, { name: "two", have: "1.0.0", latest: "2.0.0" }]);
  });

  it("writes nothing when there is nothing to say", async () => {
    const { asMarkdown } = await load();
    expect(asMarkdown([])).toBe("");
    expect(asMarkdown([{ name: "prisma", have: "7.1.0", latest: "8.0.0" }])).toContain("| 7.1.0 | 8.0.0 |");
  });
});

it("every workflow uses the Node version of the app's image", () => {
  const image = /^FROM node:(\d+)/m.exec(readFileSync(path.join(repoRoot(), "ops", "Dockerfile"), "utf8"))?.[1];
  const dir = path.join(repoRoot(), ".github", "workflows");
  const used = readdirSync(dir).flatMap((f) => [...readFileSync(path.join(dir, f), "utf8").matchAll(/node-version: "?(\d+)/g)].map((m) => `${f} ${m[1]}`));
  expect(used.length).toBeGreaterThan(0);
  expect(used.filter((u) => !u.endsWith(` ${image}`))).toEqual([]);
});
