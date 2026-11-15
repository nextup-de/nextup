"use server";
// The console's GitHub App actions (plan DEV, DEV-C1): test, save, on/off and disconnect. Each calls consoleWrite() first and writes for
// the company id it returns, never for one from the form; a support session only reads (ITC D4, D8). The private key is write-only: it
// goes in sealed with the company's own context and nothing returns it, logs it or writes it to the audit trail.
//
// Rotation: an empty key on save keeps the saved key only while the App id stays; another App needs its own key. The installation id may
// change under the same App and key.
import { revalidatePath } from "next/cache";
import { adminBase } from "@/features/admin/nav";
import { auditChanges } from "@/features/audit";
import { vaultKey, seal, integrationContext } from "@/features/connectors/vault";
import { invalidateFlags } from "@/features/flags";
import { readGithubForm, settingsFromForm } from "@/features/github/settings";
import { getDb } from "@/lib/db/client";
import { GITHUB, githubConnection, githubKey } from "@/lib/db/github";
import { saveIntegration, setIntegrationOn, getIntegration } from "@/lib/db/integrations";
import { adminActor } from "@/server/admin-session";
import { consoleActor, recordAudit } from "@/server/audit/record";
import { consoleWrite } from "@/server/console-write";
import { rsaKeyProblem, testGithub, type GithubCheck } from "@/server/github/connect";
import type { ConsoleConnectorCode, ConsoleConnectorState } from "@/server/actions/console-connectors";

export type ConsoleGithubTestState = {
  ok: boolean;
  code?: ConsoleConnectorCode;
  detail?: string;
  checks: GithubCheck[];
  app: { name: string; slug: string } | null;
  repositories: number | null;
};

const connector = { kind: "connector", id: GITHUB };
const NOT_RECORDED: ConsoleConnectorState = { ok: false, code: "invalid", detail: "audit" };
const refresh = () => revalidatePath(adminBase() + "/connectors");
const who = async () => (await adminActor()) ?? "admin code";

export async function testConsoleGithub(raw: unknown): Promise<ConsoleGithubTestState> {
  const fail = (code: ConsoleConnectorCode, detail?: string): ConsoleGithubTestState => ({ ok: false, code, ...(detail ? { detail } : {}), checks: [], app: null, repositories: null });
  const d = await consoleWrite();
  if (!d.ok) return fail(d.code);
  const parsed = settingsFromForm(readGithubForm(raw));
  if (!parsed.ok) return fail("invalid", parsed.errors.join(" "));
  // The key typed, or this company's own saved key; never one of another company.
  const pem = parsed.key ?? (await githubKey(d.c.companyId));
  if (!pem) return fail("no-token");
  try {
    const r = await testGithub(parsed.settings, pem);
    return r.ok ? { ok: true, checks: r.checks, app: r.app, repositories: r.repositories } : { ok: false, checks: r.checks, app: null, repositories: null };
  } catch {
    return fail("invalid", "The test could not run.");
  }
}

/** Save the App id and installation id, and the key when one was typed. Saving does not switch the connection on. */
export async function saveConsoleGithub(raw: unknown): Promise<ConsoleConnectorState> {
  const d = await consoleWrite();
  if (!d.ok) return d;
  const { companyId, slug } = d.c;
  const parsed = settingsFromForm(readGithubForm(raw));
  if (!parsed.ok) return { ok: false, code: "invalid", detail: parsed.errors.join(" ") };
  const existing = await githubConnection(companyId);
  let secretSealed: string | undefined;
  if (parsed.key) {
    const problem = rsaKeyProblem(parsed.key);
    if (problem) return { ok: false, code: "invalid", detail: problem };
    const key = vaultKey();
    if (!key) return { ok: false, code: "no-vault" };
    secretSealed = seal(parsed.key, key, integrationContext(companyId, GITHUB));
  } else if (!existing?.hasKey) {
    return { ok: false, code: "no-token" };
  } else if (existing.settings?.appId !== parsed.settings.appId) {
    // A key belongs to one App: another App id needs its own key.
    return { ok: false, code: "no-token", detail: "Another App needs its own private key." };
  }
  const actor = await consoleActor();
  const by = await who();
  const had = existing?.hasKey ? "sealed" : null;
  const changes = auditChanges(
    existing ? { ...(existing.settings ?? {}), privateKey: had } : null,
    { ...parsed.settings, privateKey: secretSealed !== undefined ? "new" : had },
    ["privateKey"],
  );
  try {
    await getDb().$transaction(async (tx) => {
      await saveIntegration({ companyId, system: GITHUB, settings: parsed.settings, updatedBy: by, ...(secretSealed !== undefined ? { secretSealed } : {}) }, tx);
      await recordAudit(companyId, { actor, action: "audit.connector.saved", target: connector, changes, source: "console" }, tx);
    });
  } catch (err) {
    console.warn("[console-github] save failed -", err instanceof Error ? err.name : "error");
    return NOT_RECORDED;
  }
  console.info(`[console] saved GitHub for ${slug}`);
  invalidateFlags(slug);
  refresh();
  return { ok: true };
}

export async function setConsoleGithubOn(on: boolean): Promise<ConsoleConnectorState> {
  const d = await consoleWrite();
  if (!d.ok) return d;
  const { companyId, slug } = d.c;
  const row = await githubConnection(companyId);
  if (on && !(row && row.hasKey && row.settings)) return { ok: false, code: "not-configured" };
  const actor = await consoleActor();
  const by = await who();
  let found = false;
  try {
    await getDb().$transaction(async (tx) => {
      found = await setIntegrationOn(companyId, GITHUB, on === true, by, new Date(), tx);
      if (found) await recordAudit(companyId, { actor, action: on === true ? "audit.connector.on" : "audit.connector.off", target: connector, source: "console" }, tx);
    });
  } catch (err) {
    console.warn("[console-github] on/off failed -", err instanceof Error ? err.name : "error");
    return NOT_RECORDED;
  }
  if (!found) return { ok: false, code: "not-saved" };
  console.info(`[console] switched GitHub ${on ? "on" : "off"} for ${slug}`);
  invalidateFlags(slug);
  refresh();
  return { ok: true };
}

/** Switches off and removes the sealed key; the App id and installation id stay for the form. */
export async function disconnectConsoleGithub(): Promise<ConsoleConnectorState> {
  const d = await consoleWrite();
  if (!d.ok) return d;
  const { companyId, slug } = d.c;
  const row = await getIntegration(companyId, GITHUB);
  if (!row) return { ok: false, code: "not-saved" };
  const actor = await consoleActor();
  const by = await who();
  try {
    await getDb().$transaction(async (tx) => {
      await saveIntegration({ companyId, system: GITHUB, settings: row.settings, secretSealed: null, updatedBy: by }, tx);
      await setIntegrationOn(companyId, GITHUB, false, by, new Date(), tx);
      await recordAudit(companyId, { actor, action: "audit.connector.removed", target: connector, changes: { privateKey: { before: null, after: "removed" } }, source: "console" }, tx);
    });
  } catch (err) {
    console.warn("[console-github] disconnect failed -", err instanceof Error ? err.name : "error");
    return NOT_RECORDED;
  }
  console.info(`[console] disconnected GitHub for ${slug}`);
  invalidateFlags(slug);
  refresh();
  return { ok: true };
}
