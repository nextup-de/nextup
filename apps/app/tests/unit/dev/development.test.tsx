import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { demoDev } from "@/features/demo/dev-demo";
import type { DevAnswer, DevFacts } from "@/features/github/types";
import type { Link, ReducedProject, Step } from "@/features/projects/types";
import type { JiraRow } from "@/features/projects/views";
import { createT } from "@/i18n";
import { I18nProvider } from "@/i18n/client";

const rights = vi.hoisted(() => ({ link: true, addStep: true }));
const dialogs = vi.hoisted(() => ({ presets: [] as unknown[] }));
vi.mock("@/components/dashboard/DemoProvider", () => ({ useDemo: () => ({ act: { project: { link: vi.fn() } }, S: { day: 0 }, serverMode: false }) }));
vi.mock("@/components/projects/parts", () => ({ useRights: () => rights, useSend: () => vi.fn(() => true) }));
vi.mock("@/components/projects/steps/StepPanel", () => ({ StepPanel: () => null }));
vi.mock("@/components/projects/steps/CreateStepDialog", () => ({ CreateStepDialog: (props: { preset?: unknown }) => { dialogs.presets.push(props.preset); return null; } }));
const urlId = vi.hoisted(() => ({ calls: 0 }));
vi.mock("@/lib/use-url-id", () => ({ useIdInUrl: () => { urlId.calls += 1; }, useUrlId: () => { urlId.calls += 1; return null; } }));

const { Development } = await import("@/components/projects/dev/Development");
const { PullPanel } = await import("@/components/projects/dev/PullPanel");
const { ConnectDialog } = await import("@/components/projects/dev/ConnectDialog");
const { connectIsMine, findingPreset, keepAfter, scopeOf } = await import("@/components/projects/dev/scope");
const { devView } = await import("@/features/github/dev-view");

const t = createT("en");
const link: Link = { system: "github", url: "https://github.com/nextup/line-alerts", key: "", stepId: null, day: 0 };
const step = (id: string, key: string): Step => ({ id, text: id, external: { system: "jira", key }, dropped: null } as unknown as Step);
const steps = [step("s1", "KAN-16"), step("s2", "KAN-13"), step("s3", "KAN-17"), step("s4", "KAN-11")];
const project = (patch: Partial<ReducedProject> = {}): ReducedProject => ({ id: "pj1", lead: "L. Brandt", links: [link], steps, history: [], ...patch } as unknown as ReducedProject);
const jira = { state: "off" } as unknown as JiraRow;
const ids = { projectId: "pj1", pageId: "pg1", toolId: "tl1" };
const NOW = new Date("2026-11-15T12:00:00Z");
const facts = (p: ReducedProject): DevFacts => { const a = demoDev(p, NOW); if (a.state !== "ok") throw new Error("no facts"); return a.facts; };
const render = (answer: DevAnswer, p = project(), locale: "en" | "de" = "en", stale: DevFacts | null = null) =>
  renderToStaticMarkup(h(I18nProvider, { locale, children: h(Development, { p, answer, stale, jira, ids, onLink: () => undefined, onRetry: () => undefined }) }));
const ok = (p = project()): DevAnswer => ({ state: "ok", facts: facts(p) });

describe("DEV development", () => {
  it("shows the four numbers, the groups with number, author and observed approvals, and the step key where a step matches", () => {
    const html = render(ok());
    for (const key of ["metricOpen", "metricMerge", "metricDeploys", "metricSecurity"] as const) expect(html).toContain(t(`projectDev.${key}`));
    for (const key of ["groupReview", "groupFailing", "groupDraft", "groupMerged"] as const) expect(html).toContain(t(`projectDev.${key}`));
    expect(html).toContain("#42 · K. Schmid · " + t("projectDev.approvalsSeen", { count: 1 }));
    expect(html).not.toMatch(/of \d+ approvals/);
    for (const key of ["KAN-16", "KAN-13", "KAN-17", "KAN-11"]) expect(html).toContain(`>${key}</button>`);
    expect(html).toContain(t("projectDev.deploymentsTitle"));
    expect(html).toContain("Staging");
    expect(html).toContain(t("projectDev.securityHigh", { count: 1 }));
    expect(html).toContain(t("projectDev.makeStep"));
    expect(html).toContain(t("projectDev.github") + " · " + t("projectDev.connected"));
  });

  it("shows a step key only where a step matches, and a chooser where two do", () => {
    const some = project({ steps: [step("s1", "KAN-16")] });
    const html = render(ok(some));
    expect(html).toContain(">KAN-16</button>");
    expect(html).not.toContain(">KAN-13</button>");
    const answer = ok();
    if (answer.state !== "ok") throw new Error("x");
    answer.facts.pulls[0] = { ...answer.facts.pulls[0]!, title: "KAN-16 and KAN-13 together" };
    const view = devView(answer.facts, project(), { now: NOW });
    expect(view.groups.flatMap((g) => g.pulls).find((x) => x.number === 42)).toMatchObject({ stepId: null, stepKey: null });
    expect(render(answer)).toContain(t("projectDev.chooseStep"));
  });

  it("shows a partial or unavailable number as a label, never a zero, and no green zero for security", () => {
    const answer = ok();
    if (answer.state !== "ok") throw new Error("x");
    answer.facts.coverage = { pulls: "partial", deployments: "unavailable", "code-scanning": "unavailable", dependabot: "complete" };
    const html = render(answer);
    expect(html).toContain(t("projectDev.metricPartial"));
    expect(html).toContain(t("projectDev.metricUnavailable"));
    expect(html).not.toContain(">0<");
    expect(html).toContain(t("projectDev.partial"));
  });

  it("opens a pull request in a panel with state, author, branch, step, checks, reviewers and a safe GitHub link", () => {
    const view = devView(facts(project()), project(), { now: NOW });
    const pull = view.groups[0]!.pulls[0]!;
    const html = renderToStaticMarkup(h(I18nProvider, { locale: "en", children: h(PullPanel, { pull, onClose: () => undefined, onOpenStep: () => undefined }) }));
    expect(html).toContain(t("projectDev.panelTitle", { number: 42 }));
    expect(html).toContain("kan-16-mes-trigger → main");
    expect(html).toContain(t("projectDev.openStep"));
    expect(html).toContain(t("projectDev.checkPassed", { ago: "2 min" }));
    expect(html).toContain(t("projectDev.approved"));
    expect(html).toContain(t("projectDev.waiting"));
    expect(html).toContain(t("projectDev.approvalsSeen", { count: 1 }));
    expect(html).toMatch(/href="https:\/\/github\.com\/nextup\/line-alerts\/pull\/42"[^>]*target="_blank"[^>]*rel="noopener noreferrer"|rel="noopener noreferrer"[^>]*>/);
    expect(html).toContain('role="dialog"');
  });

  it("lists GitHub and nothing else in the Connect dialog, with the link field only for who may link, and a way to replace a repository", () => {
    const dialog = (repository: string | null, answer: DevAnswer = ok()) => renderToStaticMarkup(h(I18nProvider, { locale: "en", children: h(ConnectDialog, { p: project({ links: [] }), answer, repository, onClose: () => undefined, onLinked: () => undefined }) }));
    const none = dialog(null, { state: "not-configured", reason: "repository" });
    expect(none).toContain(t("projectDev.connectTitle"));
    expect(none).toContain(t("projectDev.github"));
    for (const other of ["GitLab", "Bitbucket", "Snyk", "GitHub Actions"]) expect(none).not.toContain(other);
    expect(none).toContain(t("projectDev.repositoryAddress"));
    expect(none).toContain(t("projectDev.link"));
    const linked = dialog("nextup/line-alerts");
    expect(linked).toContain(t("projectDev.connected"));
    expect(linked).toContain(t("projectDev.replaceRepository"));
    expect(linked).not.toContain(t("projectDev.repositoryAddress"));
    rights.link = false;
    const reader = dialog(null, { state: "not-configured", reason: "repository" });
    expect(reader).toContain(t("projectDev.noRepositoryHint", { name: "L. Brandt" }));
    expect(reader).not.toContain(t("projectDev.repositoryAddress"));
    rights.link = true;
  });

  it("offers Make it a step only to who may add a step, and passes the finding as title and note", () => {
    expect(findingPreset({ text: "Outdated HTTP library", severity: "high", url: "https://github.com/x/y/security/1" })).toEqual({ title: "Outdated HTTP library", note: "high · https://github.com/x/y/security/1" });
    rights.addStep = false;
    expect(render(ok())).not.toContain(t("projectDev.makeStep"));
    rights.addStep = true;
    expect(render(ok())).toContain(t("projectDev.makeStep"));
  });

  it("renders the four states distinctly: connector missing, repository missing, no access and offline", () => {
    const connector = render({ state: "not-configured", reason: "connector" });
    expect(connector).toContain(t("projectDev.notConnectedTitle"));
    expect(connector).toContain(t("projectDev.notConnectedHint"));
    expect(connector).not.toContain(t("projectDev.noRepositoryTitle"));
    const repo = render({ state: "not-configured", reason: "repository" });
    expect(repo).toContain(t("projectDev.noRepositoryTitle"));
    expect(repo).toContain(t("projectDev.linkRepository"));
    rights.link = false;
    expect(render({ state: "not-configured", reason: "repository" })).toContain(t("projectDev.noRepositoryHint", { name: "L. Brandt" }));
    rights.link = true;
    expect(render({ state: "not-configured", reason: "disabled" })).toContain(t("projectDev.disabled"));
    const denied = render({ state: "no-access" }, project(), "en", facts(project()));
    expect(denied).toContain(t("projectDev.noAccess"));
    expect(denied).not.toContain(t("projectDev.pullsTitle"));
    const offline = render({ state: "offline" }, project(), "en", facts(project()));
    expect(offline).toContain(t("projectDev.offline").replace("'", "&#x27;"));
    expect(offline).toContain(t("projectDev.retry"));
    expect(offline).toContain("This list is from");
    expect(offline).toContain(t("projectDev.pullsTitle"));
    expect(render({ state: "offline" })).not.toContain(t("projectDev.pullsTitle"));
  });

  it("says everything through the catalog in German too", () => {
    const de = createT("de");
    const html = render(ok(), project(), "de");
    expect(html).toContain(de("projectDev.metricOpen"));
    expect(html).toContain(de("projectDev.groupFailing"));
    expect(html).not.toContain(t("projectDev.metricOpen"));
    expect(render({ state: "offline" }, project(), "de")).toContain(de("projectDev.retry"));
  });

  it("matches the demo repository's pull requests to the steps of a demo project, and says not configured without a link", () => {
    expect(demoDev(project({ links: [] }), NOW)).toEqual({ state: "not-configured", reason: "repository" });
    const a = demoDev(project(), NOW);
    if (a.state !== "ok") throw new Error("x");
    expect(a.facts.repository).toBe("nextup/line-alerts");
    const rows = devView(a.facts, project(), { now: NOW }).groups.flatMap((g) => g.pulls);
    expect(rows.map((r) => [r.number, r.stepKey])).toEqual(expect.arrayContaining([[42, "KAN-16"], [40, "KAN-13"], [43, "KAN-17"], [38, "KAN-11"]]));
    const own = demoDev(project({ steps: [step("st1", "NUP-1"), step("st2", "NUP-2")] }), NOW);
    if (own.state !== "ok") throw new Error("x");
    const own42 = devView(own.facts, project({ steps: [step("st1", "NUP-1"), step("st2", "NUP-2")] }), { now: NOW }).groups.flatMap((g) => g.pulls);
    expect(own42.filter((r) => r.stepKey).map((r) => r.stepKey).sort()).toEqual(["NUP-1", "NUP-2"]);
    expect(a.facts.findings).toHaveLength(1);
    expect(a.facts.deployments.map((d) => d.environment)).toEqual(expect.arrayContaining(["Staging", "Production"]));
  });

  it("scopes the dialog event to project, page and tool, and clears stale facts as D15 says", () => {
    expect(connectIsMine(ids, ids)).toBe(true);
    expect(connectIsMine({ ...ids, toolId: "other" }, ids)).toBe(false);
    expect(connectIsMine({ ...ids, pageId: "other" }, ids)).toBe(false);
    expect(connectIsMine({ ...ids, projectId: "other" }, ids)).toBe(false);
    expect(connectIsMine(null, ids)).toBe(false);
    const scope = scopeOf("acme", "pj1", "https://github.com/nextup/line-alerts");
    const first = ok();
    const kept = keepAfter(null, first, scope);
    expect(kept?.scope).toBe(scope);
    expect(keepAfter(kept, { state: "offline" }, scope)).toBe(kept);
    expect(keepAfter(kept, { state: "offline" }, scopeOf("acme", "pj1", "https://github.com/nextup/other"))).toBeNull();
    expect(keepAfter(kept, { state: "offline" }, scopeOf("other", "pj1", "https://github.com/nextup/line-alerts"))).toBeNull();
    expect(keepAfter(kept, { state: "no-access" }, scope)).toBeNull();
    expect(keepAfter(kept, { state: "not-configured", reason: "connector" }, scope)).toBeNull();
    expect(keepAfter(kept, { state: "not-configured", reason: "disabled" }, scope)).toBeNull();
    expect(keepAfter(null, { state: "offline" }, scope)).toBeNull();
  });
});

describe("DEV development panel", () => {
  it("opens its step panel from local state and never reads or writes ?step=", () => {
    urlId.calls = 0;
    render(ok());
    expect(urlId.calls).toBe(0);
  });
});
