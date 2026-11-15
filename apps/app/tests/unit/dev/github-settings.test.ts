import { describe, expect, it } from "vitest";
import { looksLikePrivateKey, parseGithubSettings, readGithubForm, settingsFromForm } from "@/features/github/settings";

const PEM = "-----BEGIN RSA PRIVATE KEY-----\nabc\n-----END RSA PRIVATE KEY-----";

describe("DEV github settings", () => {
  it("DEV appId and installationId must be whole positive numbers", () => {
    expect(parseGithubSettings({ appId: 12, installationId: 34 })).toEqual({ ok: true, settings: { appId: 12, installationId: 34 } });
    expect(parseGithubSettings({ appId: "12", installationId: "34" })).toEqual({ ok: true, settings: { appId: 12, installationId: 34 } });
    for (const bad of [0, -1, 1.5, "1.5", "abc", "", null, undefined, 2 ** 60, "12 34"]) {
      const r = parseGithubSettings({ appId: bad, installationId: 34 });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.errors.join(" ")).toContain("appId");
    }
    expect(parseGithubSettings({ appId: 1, installationId: bad() }).ok).toBe(false);
    expect(parseGithubSettings(null).ok).toBe(false);
    expect(parseGithubSettings([]).ok).toBe(false);
  });

  it("DEV the private key must be a PEM private key, and a public key or other text is refused", () => {
    expect(looksLikePrivateKey(PEM)).toBe(true);
    expect(looksLikePrivateKey(PEM.replace(/RSA /g, ""))).toBe(true);
    expect(looksLikePrivateKey("-----BEGIN PUBLIC KEY-----\nabc\n-----END PUBLIC KEY-----")).toBe(false);
    expect(looksLikePrivateKey("hello")).toBe(false);
    const r = settingsFromForm(readGithubForm({ appId: "1", installationId: "2", privateKey: "hello" }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join(" ")).toContain("privateKey");
  });

  it("DEV the key is write-only in the form: it is never part of the settings, and empty keeps the saved one", () => {
    const typed = settingsFromForm(readGithubForm({ appId: "1", installationId: "2", privateKey: `  ${PEM}  ` }));
    expect(typed.ok && typed.key).toBe(PEM);
    expect(typed.ok && Object.keys(typed.settings).sort()).toEqual(["appId", "installationId"]);
    const kept = settingsFromForm(readGithubForm({ appId: "1", installationId: "2" }));
    expect(kept.ok && kept.key).toBeNull();
    // Whatever else a client sends is dropped.
    expect(readGithubForm({ appId: 1, installationId: {}, privateKey: 7, extra: "x" })).toEqual({ appId: "", installationId: "", privateKey: "" });
  });

  it("DEV the settings parse back from what was saved", () => {
    const form = settingsFromForm(readGithubForm({ appId: " 123 ", installationId: "456" }));
    expect(form.ok).toBe(true);
    if (!form.ok) return;
    const stored = JSON.parse(JSON.stringify(form.settings));
    expect(parseGithubSettings(stored)).toEqual({ ok: true, settings: form.settings });
    expect(parseGithubSettings({ ...stored, privateKey: PEM })).toEqual({ ok: true, settings: { appId: 123, installationId: 456 } });
  });
});

function bad() { return "x"; }
