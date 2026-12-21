// The pure pieces of the console's Jira connector: the form -> settings and back.
import { describe, expect, it } from "vitest";
import { emptyStatusFor, formFromSettings, readJiraForm, settingsFromForm, type JiraForm } from "@/features/admin/jira-admin";

const form = (over: Partial<JiraForm> = {}): JiraForm => ({
  flavor: "cloud", siteUrl: "https://acme.atlassian.net/", email: "bot@acme.com", token: "secret", projectKey: "nup",
  epicTypeId: "10001", stepTypeId: "10002", autoEpic: true, pullNewIssues: false, pullComments: true, statusFor: emptyStatusFor(), ...over,
});

describe("settingsFromForm", () => {
  it("turns a filled form into settings: key upper-cased, site without the trailing slash, no token in them", () => {
    const r = settingsFromForm(form());
    expect(r.ok && r.settings).toMatchObject({ flavor: "cloud", siteUrl: "https://acme.atlassian.net", projectKey: "NUP", epicTypeId: "10001", stepTypeId: "10002" });
    expect(JSON.stringify(r)).not.toContain("secret");
  });

  it("names each wrong field, and refuses an unknown flavor", () => {
    const bad = settingsFromForm(form({ siteUrl: "acme", email: "x", projectKey: "1" }));
    expect(!bad.ok && bad.errors.join(" ")).toMatch(/siteUrl[\s\S]*email[\s\S]*projectKey/);
    expect(settingsFromForm(form({ flavor: "dc", email: "" })).ok).toBe(true);
    expect(settingsFromForm(form({ flavor: "server" })).ok).toBe(false);
  });

  it("needs the issue types to save, but not to test (the test is what lists them)", () => {
    expect(settingsFromForm(form({ epicTypeId: "", stepTypeId: "" })).ok).toBe(false);
    expect(settingsFromForm(form({ epicTypeId: "", stepTypeId: "" }), { forTest: true }).ok).toBe(true);
  });

  it("keeps only the status ids that are filled in", () => {
    const r = settingsFromForm(form({ statusFor: { ...emptyStatusFor(), done: "10005" } }));
    expect(r.ok && r.settings.statusFor).toEqual({ done: "10005" });
    expect(settingsFromForm(form({ statusFor: { ...emptyStatusFor(), done: "Done" } })).ok).toBe(false);
  });
});

describe("readJiraForm", () => {
  it("takes whatever a client sends and never throws", () => {
    expect(readJiraForm(null)).toMatchObject({ flavor: "cloud", siteUrl: "", token: "", autoEpic: false });
    expect(readJiraForm({ siteUrl: 5, autoEpic: "yes", token: "  t  ", statusFor: { todo: " 7 " } })).toMatchObject({
      siteUrl: "", autoEpic: false, token: "t", statusFor: { todo: "7", done: "" },
    });
  });
});

describe("formFromSettings", () => {
  it("round-trips saved settings and has no token", () => {
    const saved = settingsFromForm(form({ pullNewIssues: true }));
    if (!saved.ok) throw new Error("setup");
    const back = formFromSettings(saved.settings);
    expect(back).toMatchObject({ siteUrl: "https://acme.atlassian.net", projectKey: "NUP", pullNewIssues: true });
    expect("token" in back).toBe(false);
  });

  it("starts empty with the defaults, and keeps what it can of a half-saved row", () => {
    expect(formFromSettings({})).toMatchObject({ siteUrl: "", autoEpic: true, pullNewIssues: false, pullComments: true });
    expect(formFromSettings({ siteUrl: "https://acme.atlassian.net", projectKey: "NUP" })).toMatchObject({ siteUrl: "https://acme.atlassian.net", projectKey: "NUP" });
  });
});
