# Architecture

> **Updated 2026-11-01** · reference: how the code is organised.

An npm-workspaces monorepo driven by Turborepo (`turbo.json`). The Next.js app lives in
`apps/app/`; shared code will go to `packages/` as it appears, and the developer admin moves to
`apps/ops/` (docs/plans/2026-09-27_platform.md). Every `src/`, `prisma/` and `tests/` path in this document
is relative to `apps/app/`. Root scripts (`npm run dev`, `npm test`, ...) run the app's own.

## Layers

```
src/app/           routes. Layouts + pages + route handlers. Thin: read params, call features, render components.
src/components/    React. Props in, JSX out. No fetching, no business rules. Also the browser code of a screen, next to
                   the components that use it: hooks and stores that call server actions or keep something in
                   this browser (ideas/studio/, projects/files/uploadRun.ts, shell/navbarIndex.ts).
src/features/      the domain, one folder per entity. Pure TypeScript: no React, no DOM, no Next imports.
src/server/actions server actions: validate (zod) -> session + role -> the rules in features/ -> lib/db.
src/server/read-models  reads that combine queries with feature logic (dashboard, pilot report, ...).
src/lib/           infrastructure: db client, utils. lib/db holds the queries; a read that needs feature logic
                   goes to server/read-models. Outside lib/db only small helpers: no server action, no feature flow.
                   What a browser keeps per company: browser-prefs.ts (preferences), local-log.ts (event log).
src/config/        roles, nav, site constants. Data, not code - most product rules live here as tables.
src/styles/        design tokens (CSS variables).
```

Dependency direction, strictly one way; an arrow means "may import":

```
app            ->  everything below
components     ->  server/actions, features   (types only from the rest of server/)
server         ->  features, lib              (server/actions may use the rest of server/, and back)
features       ->  lib outside lib/db         (no React, no Next)
lib            ->  a feature file that brings no other code with it: a types.ts, constants, a small helper
everything     ->  config, types, styles
the demo       ->  the product, never back    (app/demo, components/demo, features/demo)
```

`npm run lint` runs `scripts/check-layers.mjs` and fails on an import against it, `import type` included. A read that
needs feature logic goes to `server/read-models`; a shape that a feature shares with the database goes to the
feature's `types.ts`. A screen that shows sample content takes it from the workspace (`components/workspace/samples.ts`);
a page or server file that runs without a database takes it from `server/sample-company.ts`. What still breaks a rule is listed in the script with the reason, by file; that list only gets shorter.

This keeps the domain testable with plain vitest and portable if the framework ever changes.

## Routes = the user journey

```
page.tsx               / -> /login (the public site is the nextup-landing repo)
(auth)/                global: find your company, signup, forgot-password, invite
[company]/             tenant scope - layout resolves the slug, 404s otherwise
  login/               company-branded login
  (app)/               authenticated shell (rail, top bar)
    page.tsx           role router -> ROLE_HOME[role]
    dashboard/ inbox/ raise/         the role homes: manager, leader, member
    manager/ leader/ team/           their old addresses, which redirect
    projects/ feed/ decisions/ cases/[caseId]/ ...   shared views
    settings/          company admin (manager only)
  setup/               a new company's setup
  floor/               the shop-floor tablet and QR pages, no session
admin/                 the console of a company stack
api/                   route handlers
```

`src/proxy.ts` (Next 16's name for middleware) runs before every page: subdomain -> path rewrite, redirect to the
login without a session, `ROLE_ACCESS`, and the Content-Security-Policy. It checks the cookie's signature and never
asks the database; layouts, pages and actions check again. The full list of routes is `docs/ROUTES.md`.

## Conventions

- **Naming:** folders kebab-case, React components PascalCase files, everything else camelCase.
  One component per file; a component's styles sit next to it as `Name.module.css`.
- **Styling:** tokens in `src/styles/tokens.css`; shared primitives as global `nh-*` classes in
  `globals.css` (buttons, fields, eyebrow); everything else CSS Modules. No inline style objects
  beyond a one-off. No CSS framework. Every screen at 100% zoom: the rules are in `docs/RESPONSIVE.md`.
- **Server first:** pages and layouts are server components. Add `"use client"` only to the
  leaf that needs state or events, never to a page.
- **Params are async:** `const { company } = await params;` (Next 15+).
- **Tests:** `tests/unit/` mirrors `src/` (and `prisma/` for the generators): a test sits at the path of the unit it
  tests and is named after it, never after a plan task. Checks over the whole repo have their own folders: `design/`
  (DESIGN_RULES), `docs/` (the docs registers), `contracts/` (packages/contracts), `i18n/`. Shared fixtures:
  `tests/unit/helpers/`. No tests inside `src/`. `tests/db/` (vitest against Postgres) and `tests/e2e/` (Playwright)
  name their files after the area they drive.
- **No dead code:** `npm run lint` runs `knip` (`apps/app/knip.ts`) and fails on a file nothing imports and on an
  export nobody imports. Used only in its own file: drop the `export`. Used nowhere: delete it. A file that must stay
  without an importer (a script run by hand, a feature not wired yet) goes into `knip.ts` with a comment saying why.
- **No code only tests use:** `npm run lint` also runs `scripts/check-test-only.mjs`, the same check without the tests. It
  fails on a file or an export that only a test imports: delete both, or point the test at the code the product runs. The
  few that stay are listed in the script with the reason; that list only gets shorter.
- **No import cycles:** `npm run lint` runs `scripts/check-cycles.mjs` and fails when files import each other round a
  loop (value imports, re-exports and `import()`; `import type` does not count). Break one by moving the shared piece
  down into its own file. The few that stay, in files the check may not change alone, are listed in the script.
- **Areas do not depend on each other in circles:** `npm run lint` also runs `scripts/check-areas.mjs`, the same check one level
  up. An area is a folder of `features/`, `components/` or `server/` (`features/cases`), or a file that lies there on its
  own. The dependencies that form today's circles are frozen in `scripts/area-circles.json`; a new one fails. Move the
  shared piece to the area it belongs to, no index file and no function handed round only for the check. A line that is no
  longer needed fails too: `npm run areas -w @nextup/app -- --prune` takes it out. The list only gets shorter.
- **Comments say it in words:** `npm run lint` runs `scripts/check-comments.mjs` and fails on a broken comment sentence, a
  line holding only `;`, and, in `src/`, a plan code (the name of a plan, a task or a numbered decision) in a comment.
- **No unused texts:** `npm run lint` runs `scripts/check-messages.mjs` and fails on a key of `src/i18n/messages` that
  nothing in `src/` uses; one that only tests read counts as unused. Delete it in both languages. A key that is put
  together at runtime and that the check cannot see goes into the short list in the script, with the place that builds it.
- **Functions and lines a reviewer can follow:** `npm run lint` allows 20 paths through a function (`complexity`) and 160
  characters in a line (`max-len`) under `src/`, the message catalogs excepted. `apps/app/eslint-suppressions.json` lists the older
  files over it with their number of cases. That number only goes down: after you fixed one, run
  `npx eslint --prune-suppressions` in `apps/app` and commit the file.
- **Queries:** no query inside a loop or `map`: read the whole batch once (`where: { id: { in } }`, then a Map) and
  write with `createMany` or one transaction. A query that must stay in its loop (a lease, a retry, a send to the
  outside, rows that each need their own values) says why on the line above: `// sequential: why`. A `findMany` on a
  table that grows with a company's data (people, seats, events, cases, logs) has a `take` with a named constant, or
  pages through every row with `readAll` (`lib/db/paged.ts`). One without says why: `// small table: why`,
  `// bounded: why` or `// all rows: why`.
- **Nothing named `data/`** - the repo `.gitignore` ignores that folder name everywhere.

## Contracts and decisions

`packages/contracts` (`@nextup/contracts`) holds the zod schemas two sides agree on. It has two export paths:
`@nextup/contracts` (stack <-> admin.sellux.ch) and `@nextup/contracts/public` (PILOT's public contracts: the
canonical model, the connector interfaces, the events, the webhook and API v1; the connectors, the directory import,
the public API and the webhooks in the app are written against it). Public contracts are only extended, never broken; see `packages/contracts/README.md`. Architecture decisions are recorded in `docs/adr/`
(index: `docs/adr/README.md`).

## The demo

The click-through demo and the dev panel live in three folders, and nothing of them anywhere else:

- `app/demo/` its routes, on the app's own pages.
- `components/demo/` its frame (`StaticDemo`), the dev panel and the demo controls, the raise page with its script
  (`DemoRaise`), what works that page from outside (`RaiseTools`), and `DemoWorkspace`,
  the workspace with the demo's parts plugged in (`components/workspace/demoParts.ts` is the shape of the plug).
- `features/demo/` its content: the acme company, the sample data, the script, Musterwerk's working day.

The product knows none of it. One door leads in: `app/[company]/(app)/layout.tsx` gives a company in stage demo the
`DemoWorkspace` and the dev panel, every other company the plain `WorkspaceProvider`. `scripts/check-layers.mjs` lists the few files that may import it, with the reason. The
ids of sample data (`lib/utils/sample-id.ts`) and what a browser remembers (`lib/browser-prefs.ts`) are the product's.

### The old static dashboard

The old static dashboard (`legacy/demo/`) was ported and then deleted on 23 Sep 2026. Its
`js/data.js` became `prisma/seed`, `js/store.js` became `features/cases/reducer.ts` and
`js/dashboard.js` became the role views. Comments that say "port of legacy/demo/..." point into
git history (last present at `d8ebf99`). Its two planning notes now live in `docs/`.
