// Import-cycle check: `npm run cycles -w @nextup/app`, also run by `npm run lint`, so by the required `app` check.
//
// Fails when two or more files under src/ import each other, directly or round a loop. A cycle makes the load order
// decide what a module sees (an import is `undefined` until its file has run) and ties the files so neither can be
// read, tested or moved alone. Counted: value imports, re-exports and `import()`; not `import type`, which is gone
// after compiling. Break a cycle by moving the shared piece down into its own file (docs/ARCHITECTURE.md, layers).
//
// ALLOWED lists the cycles that stay for now, each in files this check may not change on its own. Remove a line once
// its cycle is gone; the check then holds it too. A listed cycle that no longer exists fails the check as well, so the
// list cannot go stale.
import path from "node:path";
import { ROOT, files, importsOf } from "./import-graph.mjs";

const ALLOWED = [
  // Rights code (CLAUDE.md › Rights, Kevin's): the agent tab's rights read the project's sponsor, the project's
  // rights read whether the agent tab shows. Breaking it moves a rights function, so it waits for a `rights:` PR.
  ["src/features/agent/permissions.ts", "src/features/projects/permissions.ts"],
];

/** The files each file needs at run time. */
const graph = new Map(files.map((f) => [f, [...new Set(importsOf(f).filter((i) => i.to && !i.typeOnly).map((i) => i.to))]]));

// Tarjan: every strongly connected group of more than one file is a cycle (or several sharing files).
let next = 0;
const index = new Map();
const low = new Map();
const stack = [];
const onStack = new Set();
const groups = [];
function connect(v) {
  index.set(v, next);
  low.set(v, next);
  next++;
  stack.push(v);
  onStack.add(v);
  for (const w of graph.get(v)) {
    if (!index.has(w)) {
      connect(w);
      low.set(v, Math.min(low.get(v), low.get(w)));
    } else if (onStack.has(w)) low.set(v, Math.min(low.get(v), index.get(w)));
  }
  if (low.get(v) === index.get(v)) {
    const group = [];
    let w;
    do {
      w = stack.pop();
      onStack.delete(w);
      group.push(w);
    } while (w !== v);
    if (group.length > 1) groups.push(group.map((f) => path.relative(ROOT, f)).sort());
  }
}
for (const f of files) if (!index.has(f)) connect(f);

const key = (group) => [...group].sort().join(" ");
const allowed = new Set(ALLOWED.map(key));
const found = new Set(groups.map(key));
const fresh = groups.filter((g) => !allowed.has(key(g)));
const gone = ALLOWED.filter((g) => !found.has(key(g)));

for (const g of fresh) console.error(`Import cycle (${g.length} files):\n  ${g.join("\n  ")}`);
for (const g of gone) console.error(`Listed in ALLOWED but no longer a cycle, remove it from scripts/check-cycles.mjs:\n  ${g.join("\n  ")}`);
if (fresh.length > 0 || gone.length > 0) {
  console.error(`\n${fresh.length} import cycle(s) to break; ${gone.length} stale ALLOWED line(s). See the comment at the top of scripts/check-cycles.mjs.`);
  process.exit(1);
}
console.log(`No import cycles in ${files.length} files (${ALLOWED.length} allowed, listed in scripts/check-cycles.mjs).`);
