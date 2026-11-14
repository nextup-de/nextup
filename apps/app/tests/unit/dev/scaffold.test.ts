import { describe, expect, it } from "vitest";
import { reduce, type ReduceSeed } from "@/features/cases/reducer";
import { FLAGS } from "@/config/flags";
import { CASES, IDEAS, PROBLEMS, PROMISE_DAYS, ROUTES } from "@/features/demo/seed";
import { DEV_CONNECT_EVENT, type DevAnswer } from "@/features/github/types";
import { TOOL_GROUPS, TOOL_KINDS } from "@/features/projects/pages";
import { projectDev } from "@/i18n/messages/projectDev";
import { projectDevAction } from "@/server/actions/project-dev";
import { TOOL_REGISTRY } from "@/components/projects/tools/registry";
import { ev, logOf, project, SEED as SEEDX, startedLog } from "../res/project-fixture";

const holders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("DEV scaffold", () => {
  it("the development kind is in the kinds, the Project group and the registry; it is no single kind", () => {
    expect(TOOL_KINDS).toContain("development");
    expect(TOOL_GROUPS.find((g) => g.title === "projectPages.groupProject")?.kinds).toEqual(["overview", "team", "activity", "agent", "development"]);
    expect(Object.keys(TOOL_REGISTRY)).toContain("development");
  });

  it("the flag github is as decided", () => {
    expect(FLAGS.github).toMatchObject({ owner: "Kevin", defaults: { demo: true, sandbox: true, pilot: false, live: false }, added: "2026-11-14", removeBy: "2027-06-30" });
  });

  it("German has every English key with the same placeholders and says Sie, never du", () => {
    const en = projectDev.en as Record<string, string>;
    const de = projectDev.de as Record<string, string>;
    expect(Object.keys(de).sort()).toEqual(Object.keys(en).sort());
    for (const k of Object.keys(en)) {
      expect(holders(de[k]), k).toEqual(holders(en[k]));
      expect(de[k], k).not.toMatch(/\b(du|dein|deine|deinen|dir|dich|bitte dich)\b/i);
    }
    expect(de.notConnectedHint).toMatch(/Ihre/);
    expect(en.connectTitle).toBe("Connect a tool");
  });

  it("the stand-in answers the final shape, and the event name is the agreed one", async () => {
    const a: DevAnswer = await projectDevAction("p_one");
    expect(a).toEqual({ state: "not-configured", reason: "connector" });
    expect(DEV_CONNECT_EVENT).toBe("nextup:dev-connect");
  });

  it("an old log with a Development tool on a page reduces unchanged", () => {
    const seed: ReduceSeed = { cases: CASES, ideas: IDEAS, problems: PROBLEMS, routes: ROUTES, promiseDays: PROMISE_DAYS };
    void seed;
    const log = startedLog().concat(
      ev("project.page.added", "L. Brandt", "p_one", { pageId: "pg1", title: "Dev", icon: "doc", tools: [{ toolId: "t1", kind: "development" }] }, 11),
    );
    const p = project(reduce(SEEDX, logOf(log, 20)));
    expect(p.pages?.find((x) => x.id === "pg1")?.tools.map((t) => t.kind)).toEqual(["development"]);
  });
});
