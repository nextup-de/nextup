import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { I18nProvider } from "@/i18n/client";
import { githubBlockView, githubStatus, type GithubBlockView } from "@/components/admin/connectors/views";
import type { ConsoleGithubTestState } from "@/server/actions/console-github";

const actionMocks = vi.hoisted(() => ({
  testConsoleGithub: vi.fn(async () => ({ ok: true, checks: [], app: null, repositories: null })),
  saveConsoleGithub: vi.fn(async () => ({ ok: true as const })),
  setConsoleGithubOn: vi.fn(async () => ({ ok: true as const })),
  disconnectConsoleGithub: vi.fn(async () => ({ ok: true as const })),
}));
vi.mock("@/server/actions/console-github", () => actionMocks);

const { GithubBlock, githubActions } = await import("@/components/admin/connectors/GithubBlock");

const PEM = "-----BEGIN RSA PRIVATE KEY-----\nSECRETBODY\n-----END RSA PRIVATE KEY-----";
const render = (view: GithubBlockView, readOnly = false, lastTest: ConsoleGithubTestState | null = null) =>
  renderToStaticMarkup(h(I18nProvider, { locale: "en", children: h(GithubBlock, { view, readOnly, lastTest }) }));

/** The opening tag that carries a test id. */
const tag = (html: string, id: string) => new RegExp(`<[^>]*data-testid="console-connectors-github-${id}"[^>]*>`).exec(html)![0];

const none = githubBlockView(null, true);
const connected = githubBlockView({ settings: { appId: 12, installationId: 34 }, on: true, hasKey: true, lastError: null }, true);

describe("DEV github block", () => {
  it("DEV not connected: empty ids, no key saved, needs setup, the switch is disabled and Disconnect too", () => {
    expect(githubStatus(none)).toBe("needs");
    const html = render(none);
    expect(html).toContain("No key saved.");
    expect(tag(html, "switch")).toContain("disabled");
    expect(tag(html, "disconnect")).toContain("disabled");
    expect(html).toContain("Paste the private key (.pem). It is stored sealed and never shown again.");
  });

  it("DEV connected: ids filled in, key saved, on, and the key field is empty and write-only", () => {
    expect(githubStatus(connected)).toBe("on");
    const html = render(connected);
    expect(html).toContain('value="12"');
    expect(html).toContain('value="34"');
    expect(html).toContain("A key is saved.");
    const area = /<textarea[^>]*>([^<]*)<\/textarea>/.exec(html)!;
    expect(area[1]).toBe("");
    expect(area[0]).not.toContain("value=");
    // The view type has no key field at all, and nothing of a key gets into the markup.
    expect(Object.keys(connected).sort()).toEqual(["appId", "configured", "hasKey", "installationId", "lastError", "on", "vaultOk"]);
    expect(html).not.toMatch(/PRIVATE KEY-----\s*\w/);
  });

  it("DEV the view built from a row has the ids as text and never a key", () => {
    const view = githubBlockView({ settings: { appId: 1, installationId: 2 }, on: false, hasKey: true, lastError: "401" }, false);
    expect(view).toEqual({ configured: true, on: false, appId: "1", installationId: "2", hasKey: true, lastError: "401", vaultOk: false });
    expect(githubStatus(view)).toBe("error");
    expect(githubStatus({ ...view, lastError: null })).toBe("off");
    expect(githubBlockView({ settings: null, on: true, hasKey: true, lastError: null }, true).configured).toBe(false);
  });

  it("DEV a successful test shows the App name and the repository count; a failing one shows each check with its reason", () => {
    const ok = render(connected, false, { ok: true, checks: [{ id: "auth", ok: true, label: "Sign in as the App", detail: "Signed in as Fake App." }], app: { name: "Fake App", slug: "fake-app" }, repositories: 3 });
    expect(ok).toContain("Connected as Fake App, 3 repositories visible.");
    const bad = render(connected, false, { ok: false, checks: [{ id: "auth", ok: true, label: "Sign in as the App", detail: "Signed in." }, { id: "installation", ok: false, label: "Installation found", detail: "This App has no installation with that id." }], app: null, repositories: null });
    expect(bad).toContain("The test failed.");
    expect(bad).toContain("Installation found");
    expect(bad).toContain("This App has no installation with that id.");
    expect(bad).toContain('data-ok="false"');
  });

  it("DEV a support session only reads: every field and button is disabled", () => {
    const html = render(connected, true);
    for (const id of ["app", "installation", "key-input", "test", "disconnect", "save", "switch"]) expect(tag(html, id)).toContain("disabled");
  });

  it("DEV the buttons call the console actions with the form as typed", async () => {
    const form = { appId: "12", installationId: "34", privateKey: PEM };
    await githubActions.test(form);
    expect(actionMocks.testConsoleGithub).toHaveBeenCalledWith(form);
    await githubActions.save(form);
    expect(actionMocks.saveConsoleGithub).toHaveBeenCalledWith(form);
    await githubActions.setOn(true);
    expect(actionMocks.setConsoleGithubOn).toHaveBeenCalledWith(true);
    await githubActions.disconnect();
    expect(actionMocks.disconnectConsoleGithub).toHaveBeenCalledTimes(1);
  });
});
