// One company's Jira connection: opened, or why not. A failure is logged by its kind alone and stays "no Jira" for a reader.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { integrationContext, seal } from "@/features/connectors/vault";

const mocks = vi.hoisted(() => ({ get: vi.fn(), secrets: vi.fn() }));
vi.mock("@/lib/db/integrations", () => ({ JIRA: "jira", getIntegration: mocks.get, integrationSecrets: mocks.secrets }));

import { jiraConnFor } from "@/server/jira/attachments";
import { jiraOrNull, openJira } from "@/server/jira/connection";

const KEY = "ab".repeat(32);
const TOKEN = "tok-secret";
const updatedAt = new Date("2026-12-01T08:00:00Z");
const enabledAt = new Date("2026-11-01T08:00:00Z");
const settings = { flavor: "cloud", siteUrl: "https://acme.atlassian.net", email: "bot@acme.com", projectKey: "NUP", epicTypeId: "10000", stepTypeId: "10001" };
const row = { on: true, account: null, enabledAt, updatedAt, settings };
const sealed = (company = "acme") => ({ secretSealed: seal(TOKEN, Buffer.from(KEY, "hex"), integrationContext(company, "jira")), webhookSecretSealed: null });

let logged: unknown[][];
beforeEach(() => {
  logged = [];
  for (const m of ["log", "info", "warn", "error"] as const) vi.spyOn(console, m).mockImplementation((...a: unknown[]) => void logged.push(a));
  vi.stubEnv("CONNECTOR_VAULT_KEY", KEY);
  mocks.get.mockReset().mockResolvedValue(row);
  mocks.secrets.mockReset().mockResolvedValue(sealed());
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

it("opens a connection that is on, and logs nothing", async () => {
  expect(await openJira("acme")).toMatchObject({ row, settings: { projectKey: "NUP" }, api: expect.anything() });
  expect(await jiraConnFor("acme")).toMatchObject({ enabledAt, revision: updatedAt.toISOString(), settings: { projectKey: "NUP" } });
  expect(logged).toEqual([]);
});

it.each([
  ["no row", () => mocks.get.mockResolvedValue(null)],
  ["switched off", () => mocks.get.mockResolvedValue({ ...row, on: false })],
])("%s is no Jira, without a log line", async (_name, set) => {
  set();
  expect(await openJira("acme")).toEqual({ closed: "off" });
  expect(await jiraOrNull("acme")).toBeNull();
  expect(logged).toEqual([]);
});

it.each([
  ["settings", () => mocks.get.mockResolvedValue({ ...row, settings: { flavor: "cloud" } })],
  ["vault-key", () => vi.stubEnv("CONNECTOR_VAULT_KEY", "")],
  ["no-token", () => mocks.secrets.mockResolvedValue(null)],
  ["token", () => mocks.secrets.mockResolvedValue(sealed("other"))],
])("Jira is on but does not open (%s): a reader gets null, the log gets the kind", async (closed, set) => {
  set();
  expect(await openJira("acme")).toMatchObject({ closed });
  expect(await jiraOrNull("acme")).toBeNull();
  expect(logged).toEqual([["[jira] connection not opened:", closed]]);
});

it("a database failure is logged by its name, never its text, and a reader still gets null", async () => {
  mocks.secrets.mockRejectedValue(new TypeError(`cannot reach db with ${TOKEN}`));
  await expect(openJira("acme")).rejects.toThrow(TypeError);
  expect(await jiraConnFor("acme")).toBeNull();
  expect(logged).toEqual([["[jira] connection not opened:", "TypeError"]]);
});
