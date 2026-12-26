// Code only tests use: `npm run test-only -w @nextup/app`, also run by `npm run lint`, so by the required `app` check.
//
// `npm run deadcode` counts a test as a use, so a file or an export that nothing but its own test imports passes it.
// This check runs knip in production mode (knip.production.ts), without the tests, and fails on what is left over.
// Delete such code with its test; if the test checks real behaviour, point it at the code the product runs.
//
// ALLOWED lists what stays for now, one by one, with the reason. Do not add to it to get a pull request through. A listed
// entry that is used again or gone fails the check as well, so the list only gets shorter.
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const RIGHTS = "rights and sign-in code, only changed by Kevin (CLAUDE.md › Ownership)";
const RESET = "empties a cache or the demo's files between two tests; the module keeps it private otherwise";
const JIRA_TRACKER = "waits for the pull request that opens the company's Jira connection in one place, then goes";

/** "file" for a whole file, "file#name" for an export. Paths under apps/app. */
const ALLOWED = {
  "src/server/connectors/jira.ts": JIRA_TRACKER,
  "src/server/connectors/work.ts": JIRA_TRACKER,
  "src/config/nav.ts#NAV": "the old rail's places; a pull request of its own removes them",
  "src/features/auth/session.ts#getSession": RIGHTS,
  "src/features/auth/totp.ts#verifyTotp": RIGHTS,
  "src/features/projects/views.ts#isHandle": RIGHTS,
  "src/features/projects/views.ts#verdictLabel": RIGHTS,
  "src/features/security/csp.ts#NON_PAGE_POLICY": "next.config.ts reads it, and knip leaves that file out without the tests",
  "src/features/clock/due.ts#DUE_KINDS": "the five areas' clock kinds in one list, which the registry tests compare with the recorded one",
  "src/lib/db/client.ts#TenantScopeError": "the error the tenant guard throws, for the database tests that expect it",
  "src/features/demo/files-demo.ts#resetDemoFiles": RESET,
  "src/server/jira/attachments.ts#clearAttachmentCache": RESET,
  "src/server/teams/auth.ts#resetBotKeyCache": RESET,
  "src/server/teams/connector.ts#resetAppToken": RESET,
};

const args = ["knip", "--config", "knip.production.ts", "--production", "--include", "files,exports,types", "--no-config-hints", "--reporter", "json"];
const run = spawnSync("npx", args, { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
let issues;
try {
  // Code 1 means "found something"; any other failure prints no JSON.
  issues = JSON.parse(run.stdout.slice(run.stdout.indexOf("{"))).issues;
} catch {
  console.error(`knip did not run (exit ${run.status}):\n${run.stderr || run.stdout}`);
  process.exit(1);
}

const found = new Set(issues.flatMap(({ file, files, exports, types }) =>
  files.length > 0 ? [file] : [...exports, ...types].map((e) => `${file}#${e.name}`)));
const fresh = [...found].filter((id) => !ALLOWED[id]).sort();
const stale = Object.keys(ALLOWED).filter((id) => !found.has(id));

for (const id of fresh) console.error(`Used by tests only, or by nothing: ${id.replace("#", " › ")}`);
for (const id of stale) console.error(`Listed in ALLOWED but used again or gone, remove it from scripts/check-test-only.mjs: ${id}`);
if (fresh.length > 0 || stale.length > 0) {
  console.error(`\n${fresh.length} file(s) or export(s) only tests use; ${stale.length} stale ALLOWED line(s). See the top of scripts/check-test-only.mjs and docs/ARCHITECTURE.md.`);
  process.exit(1);
}
console.log(`No new code that only tests use (${Object.keys(ALLOWED).length} allowed exceptions, listed in scripts/check-test-only.mjs).`);
