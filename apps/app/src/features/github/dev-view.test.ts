import { describe, expect, it } from "vitest";
import { devView, stepOfPull } from "./dev-view";
import { projectRepo, repoOf } from "./repo";
import type { DevFacts, DeploymentFact, FindingFact, PullFact } from "./types";
import type { Link, Step } from "@/features/projects/types";

const NOW = new Date("2026-11-15T12:00:00Z");
const link = (patch: Partial<Link>): Link => ({ system: "github", url: "https://github.com/acme/app", key: "", stepId: null, day: 0, ...patch });
const step = (id: string, patch: Partial<Step> = {}) => ({ id, text: id, external: null, ...patch }) as Step;
const jira = (id: string, key: string, patch: Partial<Step> = {}) => step(id, { external: { system: "jira", key }, ...patch });
const pull = (number: number, patch: Partial<PullFact> = {}): PullFact => ({
  number, title: "Change " + number, author: "dev", branch: "feature/x", base: "main", state: "review", url: "https://github.com/acme/app/pull/" + number,
  openedAt: "2026-11-10T12:00:00Z", mergedAt: null, approvals: 0, reviewers: [], checks: [], ...patch,
});
const deploy = (environment: string, at: string, state: DeploymentFact["state"] = "success"): DeploymentFact => ({ environment, ref: "main", state, at, url: "https://github.com/acme/app/deployments" });
const finding = (id: string, severity: FindingFact["severity"]): FindingFact => ({ id, source: id.startsWith("dependabot") ? "dependabot" : "code-scanning", severity, text: id, url: "https://github.com/acme/app/security" });
const facts = (patch: Partial<DevFacts> = {}): DevFacts => ({
  repository: "acme/app", url: "https://github.com/acme/app", fetchedAt: NOW.toISOString(),
  coverage: { pulls: "complete", deployments: "complete", "code-scanning": "complete", dependabot: "complete" },
  pulls: [], deployments: [], findings: [], ...patch,
});
const merged = (number: number, openedAt: string, mergedAt: string) => pull(number, { state: "merged", openedAt, mergedAt });

describe("DEV view", () => {
  it("reads a repository address in every form and rejects other hosts", () => {
    const want = { owner: "acme", name: "app", url: "https://github.com/acme/app" };
    for (const input of ["https://github.com/acme/app", "https://github.com/acme/app.git", "https://github.com/acme/app/", "https://github.com/acme/app/pull/12", " acme/app ", "acme/app.git", "https://www.github.com/acme/app"]) expect(repoOf(input), input).toEqual(want);
    expect(repoOf("https://github.com/acme/my.repo_x-1")?.name).toBe("my.repo_x-1");
    for (const input of ["https://gitlab.com/acme/app", "https://github.com.evil.test/acme/app", "http://github.com/acme/app", "https://github.com/acme", "https://github.com/ac_me/app", "https://github.com/acme/..", "acme", "a/b/c", "", "https://user:pw@github.com/acme/app"]) expect(repoOf(input), input).toBeNull();
  });

  it("takes the newest github link without a step as the project's repository", () => {
    expect(projectRepo({ links: [] })).toBeNull();
    expect(projectRepo({ links: [link({ url: "https://github.com/acme/old" }), link({ url: "https://github.com/acme/new" })] })?.name).toBe("new");
    expect(projectRepo({ links: [link({ url: "https://github.com/acme/old" }), link({ url: "https://github.com/acme/step", stepId: "s1" })] })?.name).toBe("old");
    expect(projectRepo({ links: [link({ url: "https://github.com/acme/old" }), link({ url: "https://gitlab.com/acme/x" }), link({ system: "sharepoint", url: "https://github.com/acme/other" })] })?.name).toBe("old");
  });

  it("matches a step key as a whole word in the title or the branch, case-insensitive", () => {
    const steps = [jira("s1", "KAN-16")];
    expect(stepOfPull({ title: "KAN-16 mes trigger", branch: "x" }, steps)).toEqual([{ stepId: "s1", stepKey: "KAN-16" }]);
    expect(stepOfPull({ title: "x", branch: "kan-16-mes-trigger" }, steps)).toHaveLength(1);
    expect(stepOfPull({ title: "Fix (kan-16)", branch: "x" }, steps)).toHaveLength(1);
    expect(stepOfPull({ title: "KAN-160 other", branch: "kan-160-other" }, steps)).toEqual([]);
    expect(stepOfPull({ title: "XKAN-16", branch: "x" }, steps)).toEqual([]);
    expect(stepOfPull({ title: "x", branch: "x" }, [step("st12")])).toEqual([]);
    expect(stepOfPull({ title: "work on st12", branch: "x" }, [step("st12")])).toEqual([{ stepId: "st12", stepKey: "st12" }]);
  });

  it("exposes every candidate when two steps match and picks none, and a dropped step never matches", () => {
    const steps = [jira("s1", "KAN-16"), jira("s2", "KAN-17"), jira("s3", "KAN-18", { dropped: { why: "no", day: 1, byUserId: null } })];
    expect(stepOfPull({ title: "KAN-16 and KAN-17", branch: "x" }, steps).map((c) => c.stepId)).toEqual(["s1", "s2"]);
    expect(stepOfPull({ title: "KAN-18", branch: "x" }, steps)).toEqual([]);
    const view = devView(facts({ pulls: [pull(1, { title: "KAN-16 and KAN-17" }), pull(2, { title: "KAN-16" }), pull(3)] }), { steps }, { now: NOW });
    const rows = view.groups[0]!.pulls;
    const byNumber = (n: number) => rows.find((r) => r.number === n)!;
    expect(byNumber(1)).toMatchObject({ stepId: null, stepKey: null });
    expect(byNumber(1).candidates).toHaveLength(2);
    expect(byNumber(2)).toMatchObject({ stepId: "s1", stepKey: "KAN-16" });
    expect(byNumber(3)).toMatchObject({ stepId: null, candidates: [] });
  });

  it("counts open pulls and takes the median days to merge, odd, even and none", () => {
    const pulls = [pull(1), pull(2, { state: "failing" }), pull(3, { state: "draft" }), pull(4, { state: "closed" })];
    const none = devView(facts({ pulls }), { steps: [] }, { now: NOW });
    expect(none.numbers.open).toBe(3);
    expect(none.numbers.timeToMergeDays).toBeNull();
    const odd = devView(facts({ pulls: [merged(1, "2026-11-01T00:00:00Z", "2026-11-02T00:00:00Z"), merged(2, "2026-11-01T00:00:00Z", "2026-11-04T00:00:00Z"), merged(3, "2026-11-01T00:00:00Z", "2026-11-11T00:00:00Z")] }), { steps: [] }, { now: NOW });
    expect(odd.numbers.timeToMergeDays).toBe(3);
    const even = devView(facts({ pulls: [merged(1, "2026-11-01T00:00:00Z", "2026-11-02T00:00:00Z"), merged(2, "2026-11-01T00:00:00Z", "2026-11-04T12:00:00Z")] }), { steps: [] }, { now: NOW });
    expect(even.numbers.timeToMergeDays).toBe(2.3);
    expect(devView(facts({ pulls: [pull(9, { state: "merged", openedAt: "2026-09-01T00:00:00Z", mergedAt: "2026-09-05T00:00:00Z" })] }), { steps: [] }, { now: NOW }).numbers.timeToMergeDays).toBeNull();
  });

  it("orders the groups, leaves empty ones out, keeps merged ones of the last 30 days, newest first, and drops closed pulls", () => {
    const view = devView(facts({ pulls: [
      merged(1, "2026-10-01T00:00:00Z", "2026-10-20T00:00:00Z"),
      merged(2, "2026-10-01T00:00:00Z", "2026-11-12T00:00:00Z"),
      merged(3, "2026-09-01T00:00:00Z", "2026-10-10T00:00:00Z"),
      pull(4, { state: "draft" }), pull(5, { state: "closed" }),
      pull(6, { openedAt: "2026-11-01T00:00:00Z" }), pull(7, { openedAt: "2026-11-12T00:00:00Z" }),
    ] }), { steps: [] }, { now: NOW });
    expect(view.groups.map((g) => g.state)).toEqual(["review", "draft", "merged"]);
    expect(view.groups[0]!.pulls.map((x) => x.number)).toEqual([7, 6]);
    expect(view.groups[2]!.pulls.map((x) => x.number)).toEqual([2, 1]);
    expect(view.groups.flatMap((g) => g.pulls).some((x) => x.number === 5 || x.number === 3)).toBe(false);
  });

  it("counts the deploys of the UTC calendar month with state success, from every deployment, and lists the newest per environment", () => {
    const deployments = [
      deploy("prod", "2026-11-01T00:00:00Z"), deploy("prod", "2026-10-31T23:59:59Z"), deploy("prod", "2026-11-03T10:00:00Z"),
      deploy("staging", "2026-11-14T10:00:00Z", "failure"), deploy("staging", "2026-11-13T10:00:00Z", "unknown"), deploy("staging", "2026-11-12T10:00:00Z"),
    ];
    const view = devView(facts({ deployments }), { steps: [] }, { now: NOW });
    expect(view.numbers.deploysThisMonth).toBe(3);
    expect(view.deployments.map((d) => [d.environment, d.at])).toEqual([["prod", "2026-11-03T10:00:00Z"], ["staging", "2026-11-14T10:00:00Z"]]);
    expect(devView(facts({ deployments }), { steps: [] }, { now: new Date("2026-12-01T00:00:00Z") }).numbers.deploysThisMonth).toBe(0);
    expect(devView(facts({ deployments: [deploy("prod", "2026-11-30T23:59:59Z")] }), { steps: [] }, { now: new Date("2026-11-30T23:59:59Z") }).numbers.deploysThisMonth).toBe(1);
  });

  it("counts high and critical findings with source-prefixed ids and treats unknown severities as not high", () => {
    const findings = [finding("code-scanning:1", "critical"), finding("dependabot:1", "high"), finding("dependabot:2", "medium"), finding("code-scanning:2", "unknown"), finding("dependabot:1", "high")];
    const view = devView(facts({ findings }), { steps: [] }, { now: NOW });
    expect(view.numbers.securityHigh).toBe(2);
    expect(view.findings).toHaveLength(4);
    expect(view.findings.map((f) => f.severity)).toEqual(["critical", "high", "medium", "unknown"]);
    expect(devView(facts(), { steps: [] }, { now: NOW }).numbers.securityHigh).toBe(0);
  });

  it("gives null and a coverage label, never an exact zero, when a collection is partial or unavailable", () => {
    const view = devView(facts({
      coverage: { pulls: "partial", deployments: "unavailable", "code-scanning": "complete", dependabot: "unavailable" },
      pulls: [pull(1), merged(2, "2026-11-01T00:00:00Z", "2026-11-03T00:00:00Z")],
    }), { steps: [] }, { now: NOW });
    expect(view.numbers).toEqual({ open: null, timeToMergeDays: null, deploysThisMonth: null, securityHigh: null });
    expect(view.coverage).toEqual({ open: "partial", timeToMerge: "partial", deploys: "unavailable", security: "unavailable" });
    expect(view.groups.flatMap((g) => g.pulls)).toHaveLength(2);
    expect(devView(facts({ coverage: { pulls: "complete", deployments: "complete", "code-scanning": "partial", dependabot: "complete" } }), { steps: [] }, { now: NOW }).coverage.security).toBe("partial");
  });
});
