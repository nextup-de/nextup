import { expect, it } from "vitest";
import { canSearchFiles, canWriteFiles, grantedScopes, M365_SCOPE, SIGN_IN_SCOPE } from "@/features/auth/entra";
import { GRAPH_SCOPE, refreshRequestBody } from "@/features/m365/token";

const READ = "https://graph.microsoft.com/Files.Read.All";
const WRITE = "https://graph.microsoft.com/Files.ReadWrite.All";

it("FIL write scope the connect flow asks for Files.ReadWrite.All; the refresh asks for nothing new", () => {
  expect(M365_SCOPE.split(" ")).toContain(WRITE);
  expect(M365_SCOPE.split(" ")).not.toContain(READ);
  // A refresh token granted Files.Read.All before FIL-P1 would be refused (consent_required) if the refresh named
  // Files.ReadWrite.All; .default returns what is already granted, so old connections keep searching.
  expect(GRAPH_SCOPE.split(" ").sort()).toEqual(["https://graph.microsoft.com/.default", "offline_access"]);
  expect(GRAPH_SCOPE).not.toMatch(/Files\./);
  expect(refreshRequestBody({ clientId: "a", clientSecret: "b", refreshToken: "r" }).get("scope")).toBe(GRAPH_SCOPE);
  expect(SIGN_IN_SCOPE).not.toMatch(/Files/);
});

it("FIL write scope a grant with Files.ReadWrite.All may search and write", () => {
  const scopes = grantedScopes(`${WRITE} https://graph.microsoft.com/User.Read`);
  expect(canSearchFiles(scopes)).toBe(true);
  expect(canWriteFiles(scopes)).toBe(true);
  expect(canWriteFiles(["files.readwrite.all"])).toBe(true);
});

it("FIL write scope a grant with only Files.Read.All may search but not write", () => {
  const scopes = grantedScopes(`${READ} https://graph.microsoft.com/User.Read`);
  expect(canSearchFiles(scopes)).toBe(true);
  expect(canWriteFiles(scopes)).toBe(false);
  expect(canWriteFiles(["offline_access", "Files.Read"])).toBe(false);
  expect(canWriteFiles([])).toBe(false);
});
