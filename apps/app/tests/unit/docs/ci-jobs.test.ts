// AUD-A1: CI runs the database suite and the brain suite, not only the unit and e2e suites.
// Reads .github/workflows/ci.yml as text; a job's block runs from its key to the next job key.
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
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

// Supply chain (20 Dec 2026): every third-party action is pinned to a full commit SHA with its version in a comment,
// so a moved tag cannot change what runs. Dependabot (github-actions) keeps the pins current.
describe("CI workflows pin every action to a commit", () => {
  const dir = path.join(repoRoot(), ".github", "workflows");
  const files = readdirSync(dir).filter((f) => f.endsWith(".yml"));

  it.each(files)("%s: every remote `uses:` is <owner>/<repo>@<40-hex sha> # v<version>", (file) => {
    const uses = readFileSync(path.join(dir, file), "utf8")
      .split(/\r?\n/)
      .map((l) => /^\s*(?:- )?uses: (\S+.*)$/.exec(l)?.[1])
      .filter((u): u is string => !!u && !u.startsWith("./"));
    for (const u of uses) expect(u).toMatch(/^[\w.-]+\/[\w./-]+@[0-9a-f]{40} # v\d+(\.\d+)*$/);
  });

  it("images.yml grants packages: write only to the jobs that push, not to the whole workflow", () => {
    const yaml = readFileSync(path.join(dir, "images.yml"), "utf8");
    const top = /^permissions:\n((?: {2}.*\n)+)/m.exec(yaml)?.[1] ?? "";
    expect(top).toContain("contents: read");
    expect(top).not.toContain("packages");
  });
});

// stack/ and ops/ change real machines; since 20 Dec 2026 a PR that touches them runs shellcheck and the stack tests
// that need no Docker-in-Docker host, and the required gate `app` waits for them.
describe("CI checks the stack scripts", () => {
  const yaml = readFileSync(path.join(repoRoot(), ".github", "workflows", "ci.yml"), "utf8");

  it("has a stack job: shellcheck on stack/ and ops/, the host-free stack tests, the node tests", () => {
    const block = jobBlock(yaml, "stack");
    expect(block).not.toBeNull();
    expect(block).toContain("if: needs.guard.outputs.stack == 'true'");
    expect(block).toContain("shellcheck -S error");
    // Every test that does not start the Docker-in-Docker host, picked by what it sources, not by a hand-kept list.
    expect(block).toContain('$(grep -L "lib/host.sh" stack/tests/*.test.sh)');
    expect(block).toContain("node --test stack/caddy/webhook.test.mjs stack/automation/gate/server.test.mjs");
  });

  it("the gate `app` needs the stack job", () => {
    expect(jobBlock(yaml, "app")).toMatch(/needs: \[guard, lint, unit, build, stack\]/);
  });

  it("the rule picks the host-free tests: enough of them, rotate-keys included, and none starts the Docker-in-Docker host", () => {
    const dir = path.join(repoRoot(), "stack", "tests");
    const picked = readdirSync(dir)
      .filter((f) => f.endsWith(".test.sh"))
      .map((f) => ({ f, src: readFileSync(path.join(dir, f), "utf8") }))
      .filter(({ src }) => !src.includes("lib/host.sh"));
    expect(picked.length).toBeGreaterThan(5);
    expect(picked.map(({ f }) => f)).toContain("rotate-keys.test.sh");
    for (const { f, src } of picked) expect(src, f).not.toMatch(/host_up/);
  });
});
