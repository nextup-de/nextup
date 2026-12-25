// Import directions between the folders of src/: `npm run layers -w @nextup/app`, also run by `npm run lint`, so by the
// required `app` check. The rules are docs/ARCHITECTURE.md › Layers: app -> components, features, server -> lib; and the
// click-through demo (app/demo, components/demo, features/demo) knows the product, never the other way round.
//
// Fails when a file imports against that direction. `import type` counts too: it is gone after compiling, but it still
// says who knows whom. What to do instead: a screen that shows sample content takes it from the workspace
// (components/workspace/samples.ts), a page or server file without a database from server/sample-company.ts; a read that needs feature logic goes to server/read-models, a shape that
// two folders share goes to an import-free types.ts of its feature, browser code goes next to its components.
//
// ALLOWED lists what stays for now, by file, with the reason. Do not add to it to get a pull request through. A listed
// import that no longer exists fails the check as well, so the list only gets shorter.
import path from "node:path";
import { ROOT, files, importsOf } from "./import-graph.mjs";

const EVENT_STORE = "the event store: appending an event, its projection and the relabelling move together or not at all";
const SEED = "a company's content is built from its rows here, because the event store and the viewer's log need it";
const RIGHTS = "rights and sign-in code, only changed by Kevin (CLAUDE.md › Ownership)";
const ROWS = "turns stored rows into the feature's shape and back, in the company's memo; the seed above needs it";
const AI = "the AI gate's settings and budget; a visibility test pins both files where they are";

const NO_DATABASE = "what the server shows when no database answers: the one door to the demo company and the sample settings";
const DEMO_COMPANY = "writes a demo company into the database: its ids, its content, its working day";

/** Demo files any file may import, with the reason. The screens that ask for profiles change with #1452, so by target, not by file. */
const DEMO_OPEN = {
  "features/demo/profiles.ts": "made-up site and address on a person's card, until profiles come from the company directory",
};
/** The demo's own folders: they may import the product; the product imports them only as listed below. */
const DEMO = ["app/demo", "components/demo", "features/demo"];

/** file -> [reason, the files it may import against the direction]. Paths under src/. */
const ALLOWED = {
  "lib/db/events.ts": [EVENT_STORE, ["features/cases/persist.ts", "features/clock/calendar.ts"]],
  "lib/db/case-lock.ts": [EVENT_STORE, ["features/cases/persist.ts"]],
  "lib/db/log-walk.ts": [EVENT_STORE, ["features/cases/persist.ts"]],
  "lib/db/projections/case-view.ts": [EVENT_STORE, [
    "features/cases/persist.ts", "features/cases/reducer.ts", "features/cases/visibility.ts", "features/clock/calendar.ts",
  ]],
  "lib/db/pseudonymise.ts": [EVENT_STORE, ["features/cases/relabel.ts", "features/cases/stamp.ts", "features/privacy/pseudonymise.ts"]],

  "lib/db/viewer-log.ts": [RIGHTS, ["features/cases/persist.ts", "features/cases/reducer.ts", "features/cases/visibility.ts", "features/projects/views.ts"]],
  "lib/db/projections/visible.ts": [RIGHTS, ["features/cases/visibility.ts"]],
  "lib/db/knowledge.ts": [RIGHTS, ["features/cases/visibility.ts"]],
  "lib/db/sessions.ts": [RIGHTS, ["features/auth/cookie.ts"]],
  "features/auth/session.ts": [RIGHTS, ["next/headers", "lib/db/mode.ts", "lib/db/sessions.ts"]],

  "lib/db/companies.ts": [SEED, ["features/company/parse.ts"]],
  "lib/db/structure-writes.ts": [SEED, ["features/company/parse.ts", "features/knowledge/rules.ts"]],
  "lib/db/structure-csv.ts": ["the plan's types sit next to the code that makes it", ["features/api/structure-csv.ts"]],
  "lib/db/approvals-config.ts": [ROWS, ["features/approvals/config.ts"]],
  "lib/db/calendar.ts": [ROWS, ["features/clock/index.ts"]],
  "lib/db/rules.ts": [ROWS, ["features/knowledge/rules.ts"]],

  "lib/db/ai.ts": [AI, ["features/ai/settings.ts"]],
  "lib/db/ai-usage.ts": [AI, ["features/ai/budget.ts"]],

  "components/workspace/WorkspaceProvider.tsx": ["the workspace's one door to the demo: sample data and the dev panel's tools", ["components/demo/workspace.ts"]],
  "components/shell/SimpleShell.tsx": ["the dev panel's place in the shell; it shows nothing in a company with real people", ["components/demo/DevPanel.tsx"]],
  "components/ideas/useRaisePage.ts": ["the dev panel and the demo controls fill the open raise page, which needs its live state", ["components/demo/useRaiseDemo.ts"]],
  "features/ideas/brief.ts": ["the written briefs of the demo seed's ideas, by idea id; stored demo companies carry none of their own", ["features/demo/briefs.ts"]],
  "features/projects/permissions.ts": [RIGHTS, ["features/demo/types.ts"]],
  "features/projects/views.ts": [RIGHTS, ["features/demo/types.ts"]],
  "server/sample-company.ts": [NO_DATABASE, [
    "features/demo/admin.ts", "features/demo/companies.ts", "features/demo/index.ts", "features/demo/seed.ts", "features/demo/settings.ts",
    "features/demo/structure.ts",
  ]],
  "server/demo-identity.ts": [DEMO_COMPANY, ["features/demo/identity.ts"]],
  "server/platform-jobs-sync.ts": [DEMO_COMPANY, ["features/demo/content.ts"]],
  "server/scheduler/life.ts": [DEMO_COMPANY, ["features/demo/life/plan.ts"]],
};

/** The folder rule a path falls under: its first folder, with lib/db on its own. */
const under = (file, ...dirs) => dirs.some((d) => file.startsWith(d + "/"));
const rel = (file) => path.relative(path.join(ROOT, "src"), file).split(path.sep).join("/");

const imports = new Map(files.map((f) => [rel(f), importsOf(f).map((i) => ({ ...i, to: i.to && rel(i.to) }))]));

/** A feature file that brings no other code with it: types, constants, small helpers over lib/utils. lib may use it. */
const isLeaf = (file) => imports.get(file).every((i) => i.typeOnly || !i.to || under(i.to, "lib/utils"));

/** Why `from` may not import this, or null when it may. */
function broken(from, { spec, to, typeOnly }) {
  if (!to) return under(from, "features") && /^(react|react-dom|next)(\/|$)/.test(spec) ? "features are plain TypeScript, without React or Next" : null;
  if (under(from, "lib")) {
    if (under(to, "app", "components", "server")) return "lib is the lowest layer";
    if (under(to, "features") && !isLeaf(to)) return "lib may use only a feature file that brings no other code with it (types, constants)";
  }
  if (under(from, "features") && under(to, "app", "components", "server", "lib/db")) return "features are pure: no screens, no server code, no database";
  if (under(from, "server") && under(to, "app", "components")) return "server code does not know the screens";
  if (under(from, "components")) {
    if (under(to, "app", "lib/db")) return "components get plain props; pages and server code read the database";
    if (under(to, "server") && !under(to, "server/actions") && !typeOnly) return "components call server actions only; from other server code they may take types";
  }
  if (under(from, "config", "types") && !typeOnly && !under(to, "config", "types")) return "config is data";
  if (under(to, ...DEMO) && !under(from, ...DEMO)) return "the product does not know the demo";
  return null;
}

const used = new Set();
const problems = [];
let kept = 0;
for (const [from, list] of imports) {
  for (const i of list) {
    const why = broken(from, i);
    if (!why) continue;
    const target = i.to ?? i.spec;
    if (DEMO_OPEN[target] && under(from, "components", "features")) {
      used.add(target);
      continue;
    }
    if (ALLOWED[from]?.[1].includes(target)) {
      used.add(`${from} ${target}`);
      continue;
    }
    problems.push(`src/${from}\n    imports ${i.to ? "src/" : ""}${target}: ${why}`);
  }
}
const stale = [];
for (const [from, [, targets]] of Object.entries(ALLOWED)) for (const t of targets) {
  kept++;
  if (!used.has(`${from} ${t}`)) stale.push(`src/${from} -> ${t}`);
}

for (const target of Object.keys(DEMO_OPEN)) {
  kept++;
  if (!used.has(target)) stale.push(`src/${target}`);
}

for (const p of problems) console.error(`Import against the layers:\n  ${p}`);
for (const s of stale) console.error(`Listed in ALLOWED but gone, remove it from scripts/check-layers.mjs:\n  ${s}`);
if (problems.length > 0 || stale.length > 0) {
  console.error(`\n${problems.length} import(s) against the layers; ${stale.length} stale ALLOWED line(s). See the top of scripts/check-layers.mjs and docs/ARCHITECTURE.md.`);
  process.exit(1);
}
console.log(`Import directions hold in ${files.length} files (${kept} allowed exceptions, listed in scripts/check-layers.mjs).`);
