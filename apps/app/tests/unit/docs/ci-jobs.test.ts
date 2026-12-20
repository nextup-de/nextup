// AUD-A1: CI runs the database suite and the brain suite, not only the unit and e2e suites.
// Reads .github/workflows/ci.yml as text; a job's block runs from its key to the next job key.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { repoRoot } from "./register";

function jobBlock(yaml: string, key: string): string | null {
  const lines = yaml.split(/\r?\n/);
  const start = lines.findIndex((l) => l === `  ${key}:`);
  if (start === -1) return null;
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((l) => /^ {2}[A-Za-z0-9_-]+:\s*$/.test(l) || /^\S/.test(l));
  return [lines[start], ...(end === -1 ? rest : rest.slice(0, end))].join("\n");
}

describe("AUD CI runs every suite", () => {
  const yaml = readFileSync(path.join(repoRoot(), ".github", "workflows", "ci.yml"), "utf8");

  it("has a db-tests job that runs ops/test-db.sh against a postgres:17 service", () => {
    const block = jobBlock(yaml, "db-tests");
    expect(block).not.toBeNull();
    expect(block).toContain("ops/test-db.sh");
    expect(block).toContain("postgres:17");
  });

  it("has a brain-tests job that runs pytest in services/brain", () => {
    const block = jobBlock(yaml, "brain-tests");
    expect(block).not.toBeNull();
    expect(block).toContain("pytest");
    expect(block).toContain("services/brain");
  });
});

// Main was red only from e2e-db, which ran after the merge (5 of 16 main runs, Dec 2026). Since 20 Dec 2026 it runs
// whenever e2e does, so also on every PR to main (the train zug/*, Dependabot, a hotfix), and the required gate e2e-ok
// waits for it: nothing lands on main without e2e-db green.
describe("CI runs e2e-db before a train lands", () => {
  const yaml = readFileSync(path.join(repoRoot(), ".github", "workflows", "ci.yml"), "utf8");

  it("runs e2e-db under the same condition as e2e: a PR to main (train, Dependabot, hotfix) and off a PR", () => {
    const db = jobBlock(yaml, "e2e-db");
    const e2e = jobBlock(yaml, "e2e");
    expect(db).not.toBeNull();
    const cond = "if: needs.guard.outputs.heavy == 'true' && needs.guard.outputs.app == 'true'";
    expect(db).toContain(cond);
    expect(e2e).toContain(cond);
    expect(db).toMatch(/^ {4}needs: guard$/m);
  });

  it("makes the required gate e2e-ok wait for e2e-db and accept it skipped", () => {
    const block = jobBlock(yaml, "e2e-ok");
    expect(block).not.toBeNull();
    expect(block).toContain("name: e2e · Playwright, demo mode");
    expect(block).toMatch(/needs: \[[^\]]*\be2e-db\b[^\]]*\]/);
    expect(block).toContain("needs.e2e-db.result");
    expect(block).toMatch(/case "\$DB" in success\|skipped\)/);
  });
});
