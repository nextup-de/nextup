// Circles between areas: `npm run areas -w @nextup/app`, also run by `npm run lint`, so by the required `app` check.
//
// check-cycles.mjs keeps files from importing each other round a loop. Areas can still do it without a single file cycle:
// cases/permissions.ts reads projects/permissions.ts, projects/permissions.ts reads cases/visibility.ts, and neither area can be read,
// tested or moved alone. An area is a folder of features/, components/ or server/, or a file that lies there on its own.
// Counted as in check-cycles.mjs: value imports, re-exports and `import()`; not `import type`.
//
// area-circles.json holds the dependencies that form today's circles, by layer and area. A new one fails: move the shared
// piece to the area it belongs to. Do not add to the list to get a pull request through. A listed one that is gone, or that
// is no longer part of a circle, fails as well; `--prune` takes those lines out and never adds one.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { circles, files, importsOf, ROOT } from "./import-graph.mjs";

const LAYERS = ["features", "components", "server"];
const LIST = path.join(ROOT, "scripts", "area-circles.json");
const listed = JSON.parse(readFileSync(LIST, "utf8"));

const rel = (file) => path.relative(path.join(ROOT, "src"), file).split(path.sep);
/** The area a file belongs to in this layer (its folder, or its own name when it lies there on its own), or null. */
const areaIn = (layer, file) => {
  const parts = rel(file);
  return parts[0] === layer ? parts[1] : null;
};

/** area -> the areas it needs, each with the imports that say so. */
function areasOf(layer) {
  const areas = new Map();
  for (const file of files) {
    const from = areaIn(layer, file);
    if (!from) continue;
    if (!areas.has(from)) areas.set(from, new Map());
    for (const { to: target, typeOnly } of importsOf(file)) {
      const to = target && !typeOnly ? areaIn(layer, target) : null;
      if (!to || to === from) continue;
      const needs = areas.get(from);
      needs.set(to, [...(needs.get(to) ?? []), `src/${rel(file).join("/")} imports src/${rel(target).join("/")}`]);
    }
  }
  return areas;
}

/** The shortest way from one area to another, as the areas on it. */
function way(areas, from, to) {
  const queue = [[from]];
  const seen = new Set([from]);
  for (const done of queue) {
    const last = done.at(-1);
    if (last === to) return done;
    for (const next of areas.get(last).keys()) if (!seen.has(next)) {
      seen.add(next);
      queue.push([...done, next]);
    }
  }
  return [];
}

const kept = {};
const summary = [];
let fresh = 0;
let stale = 0;
for (const layer of LAYERS) {
  const areas = areasOf(layer);
  const groups = circles(new Map([...areas].map(([a, needs]) => [a, [...needs.keys()]])));
  const inCircle = (a, b) => groups.some((g) => g.includes(a) && g.includes(b));
  const old = listed[layer] ?? {};
  kept[layer] = {};
  for (const from of [...areas.keys()].sort()) for (const [to, imports] of [...areas.get(from)].sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (!inCircle(from, to)) continue;
    if (old[from]?.includes(to)) {
      (kept[layer][from] ??= []).push(to);
      continue;
    }
    fresh++;
    console.error(`New circle between areas: ${layer}/${from} needs ${layer}/${to}, and ${way(areas, to, from).join(" -> ")} leads back.\n  ${imports.join("\n  ")}`);
  }
  for (const [from, tos] of Object.entries(old)) for (const to of tos) if (!kept[layer][from]?.includes(to)) {
    stale++;
    console.error(`Listed in scripts/area-circles.json but no longer part of a circle: ${layer}/${from} -> ${layer}/${to}`);
  }
  summary.push(`${layer} ${groups.reduce((n, g) => n + g.length, 0)} of ${areas.size} areas, ${Object.values(kept[layer]).flat().length} dependencies`);
}

if (process.argv.includes("--prune") && stale > 0) {
  writeFileSync(LIST, JSON.stringify(kept, null, 2) + "\n");
  console.log(`Took ${stale} line(s) out of scripts/area-circles.json.`);
  stale = 0;
}
if (fresh > 0 || stale > 0) {
  console.error(`\n${fresh} new dependency(ies) in a circle; ${stale} stale line(s), which \`npm run areas -w @nextup/app -- --prune\` takes out. One import can close a circle over many areas: look above for the one you added. See the top of scripts/check-areas.mjs.`);
  process.exit(1);
}
console.log(`No new circles between areas. Frozen in scripts/area-circles.json: ${summary.join("; ")}.`);
