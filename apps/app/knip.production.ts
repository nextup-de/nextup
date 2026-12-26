// The second dead-code check: what only tests keep alive. Read by scripts/check-test-only.mjs (`npm run lint`), which
// also holds the frozen list of today's exceptions. It starts from the entries of knip.ts that end in `!` (what ships
// or runs by hand), so a test that imports a file no longer counts as a use.
import type { KnipConfig } from "knip";
import base from "./knip";

const config: KnipConfig = {
  ...base,
  project: ["src/**/*.{ts,tsx}!", "prisma/**/*.ts!", "scripts/**/*.mjs!"],
  // An export its own file uses is live code; that a test also reads it is fine.
  ignoreExportsUsedInFile: true,
  // Nothing is ignored by file here: the exceptions are named one by one in the script.
  ignoreIssues: {},
};

export default config;
