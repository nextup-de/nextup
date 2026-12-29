import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import noInlineStrings from "./eslint/no-inline-strings.mjs";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Collaborator drop-zone (gitignored): mockups, Figma exports, screenshots.
    "uploads/**",
  ]),
  // An import or variable nobody uses fails the lint. Naming a field only to leave it out of the rest (`{ id: _id, ...rest }`) is a use.
  { rules: { "@typescript-eslint/no-unused-vars": ["error", { ignoreRestSiblings: true }] } },
  // What a reviewer can still follow: at most 20 paths through one function, at most 160 characters in a line. The files
  // that were over it when the limit came are in eslint-suppressions.json with their number of cases, and that number only
  // goes down: one case more fails the lint, one case fewer too, until `npx eslint --prune-suppressions` (in apps/app)
  // writes the lower number. Do not add to the list to get a pull request through; split the function or break the line.
  // The message catalogs are whole sentences and stay out.
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/i18n/messages/**"],
    rules: { complexity: ["error", { max: 20 }], "max-len": ["error", { code: 160 }] },
  },
  // Plan LNG, D9: user-facing text goes through the message catalog (src/i18n). Operator console, API JSON,
  // developer tools, preview data and the catalog itself are out of scope.
  {
    files: [
      "src/components/**/*.{ts,tsx}",
      "src/app/**/*.{ts,tsx}",
      "src/features/cases/{notice,permissions,rows,discussion}.ts",
      "src/features/loop/notice.ts",
      "src/features/ideas/{raise,receivers,replies,finalize,benchmarks,company-read}.ts",
      "src/features/projects/{permissions,views}.ts",
      "src/server/{case-notice,loop-notice}.ts",
      "src/server/actions/{events,ideas,members,tickets}.ts",
      "src/features/tenant/members.ts",
      "src/features/{evaluate,knowledge,m365}/**/*.ts",
      "src/server/jira/**/*.ts",
      "src/server/{jira-sync,m365-*}.ts",
      "src/server/connectors/**/*.ts",
    ],
    ignores: [
      "src/components/admin/**",
      "src/app/admin/**",
      "src/app/api/**",
      "src/components/demo/{DevPanel,DemoControls}.tsx",
      "src/components/demo/demoSteps.ts", // the static demo's own steps, English only like its controls
      "**/*Preview.ts",
      "src/i18n/messages/**",
    ],
    plugins: { nextup: noInlineStrings },
    rules: { "nextup/no-inline-strings": "error" },
  },
]);

export default eslintConfig;
