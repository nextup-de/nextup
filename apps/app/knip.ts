// Dead-code check: `npm run deadcode -w @nextup/app`, also run by `npm run lint`, so by the required `app` check.
// It fails on a file nothing imports and on an export nobody imports. An export used only in its own
// file: drop the `export`. Used nowhere: delete it. https://knip.dev/reference/configuration
//
// Next's own entry files (page, layout, route, error, not-found, opengraph-image, instrumentation,
// proxy, next.config, ...) and their convention exports (metadata, generateMetadata, dynamic,
// revalidate, runtime, viewport, generateStaticParams, the HTTP method handlers) come from knip's
// Next plugin; vitest, playwright, eslint and stylelint files from their plugins.
import type { KnipConfig } from "knip";

// knip loads every Playwright config named in package.json, and playwright.live.config.ts throws without an
// address to test. Any address will do for reading which spec files it runs.
process.env.INTERVIEW_URL ??= "http://localhost:3000/acme";

// A trailing `!` marks what ships or runs outside the tests: `npx knip --production` then lists the code only tests
// keep alive (not part of the check; the cleanup of 20 Dec 2026 left some on purpose, see its PRs).
const config: KnipConfig = {
  entry: [
    // Scripts people and the stack run by hand or with tsx (docs/ADMIN.md, stack/compose.yml, prisma/README.md).
    "prisma/*.ts!",
    "prisma/generators/*/run*.ts!",
    "prisma/generators/pilot/report.ts!",
    "prisma7.config.ts!",
    "scripts/**/*.mjs!",
    // Test entry points the plugins do not find: e2e specs and helpers, the fake servers, fixture scripts,
    // the config test files at the app root.
    "tests/e2e/**/*.{ts,mjs}",
    "tests/fake-*/**/*.{ts,mjs}",
    "tests/fixtures/**/*.mjs",
    "vitest.*.ts",
    // Kept on purpose though nothing imports it yet: the Requests tool's form builder (docs/PROJECTS.md).
    "src/components/projects/requests/builder/FormBuilder.tsx!"
  ],
  project: ["**/*.{ts,tsx,mts,mjs}!"],
  playwright: { "config": ["playwright.config.ts", "playwright.db.config.ts", "playwright.visual.config.ts"] },
  vitest: { "config": ["vitest.config.ts", "vitest.db.config.ts", "vitest.load.config.ts"] },
  ignoreIssues: {
    // Only what is left after the cleanup of 20 Dec 2026, each in a file this check may not change on its own.
    // Remove a line once its file is clean; `npx knip` then holds that file too.
    // Sign-in and access (CLAUDE.md › Ask Kevin first): RESERVED_SLUGS, getSession, Session, TOTP_STEP_SECONDS,
    // TOTP_DIGITS are exported and used only in their own files.
    "src/features/auth/request.ts": ["exports"],
    "src/features/auth/session.ts": ["exports", "types"],
    "src/features/auth/totp.ts": ["exports"],
    // Rights (own rights: PR, Kevin decides): holdsRole, AWAY_MAX_DAYS, isHandle, escalatedToViewer, VisRole,
    // ToolLink, JiraRowChip.
    "src/features/agent/permissions.ts": ["exports"],
    "src/features/overload/rights.ts": ["exports"],
    "src/features/projects/views.ts": ["exports", "types"],
    "src/features/cases/visibility.ts": ["types"],
    // Files of the security review, left to their owner: NEEDS_WHERE, NEEDS_DATA, IDENTIFYING_LOOKUPS;
    // MAX_WEBHOOK_URL, DeliveryStatus; the structure import's plan types.
    "src/lib/db/scope.ts": ["exports"],
    "src/features/api/webhook-form.ts": ["exports", "types"],
    "src/features/api/structure-csv.ts": ["types"],
    // The loop's mail types are its notify types under a second name with a wider type, on purpose.
    "src/features/notify/areas/case.ts": ["duplicates"],
    "src/features/notify/areas/project.ts": ["duplicates"]
  }
};

export default config;
