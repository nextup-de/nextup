// Every export of a "use server" file is a server action: a browser can call it with arguments of its own choosing. So none may take the company (or the
// actor) from its caller - it resolves them from the session (getViewerFor). Review of 18 Dec 2026, finding 5: settleApproval was such an export; it now
// lives in server/approvals-settle.ts, which is not a "use server" module.
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SRC = path.resolve(__dirname, "../../../../src");

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return files(full);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [full] : [];
  });
}

const useServer = files(SRC).filter((f) => /^\s*(\/\/[^\n]*\n\s*)*["']use server["']/.test(readFileSync(f, "utf8")));

describe("server actions take no company from their caller", () => {
  it("finds the server action files", () => {
    expect(useServer.some((f) => f.endsWith(path.join("server", "actions", "approvals.ts")))).toBe(true);
  });

  it("no exported action has a companyId parameter", () => {
    const offenders = useServer.flatMap((f) => {
      const text = readFileSync(f, "utf8");
      return [...text.matchAll(/^export\s+(?:async\s+)?function\s+(\w+)\s*\(([^)]*)\)/gm)]
        .filter((m) => /\bcompanyId\b/.test(m[2]))
        .map((m) => `${path.relative(SRC, f)}: ${m[1]}`);
    });
    expect(offenders).toEqual([]);
  });

  it("settleApproval is not a server action", () => {
    const settle = readFileSync(path.join(SRC, "server", "approvals-settle.ts"), "utf8");
    expect(settle).toMatch(/export async function settleApproval\(companyId/);
    expect(settle).not.toMatch(/^\s*["']use server["']/m);
  });
});
