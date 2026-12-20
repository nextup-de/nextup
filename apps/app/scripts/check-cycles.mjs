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
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(ROOT, "src");

const ALLOWED = [
  // Rights code (CLAUDE.md › Rights, Kevin's): the agent tab's rights read the project's sponsor, the project's
  // rights read whether the agent tab shows. Breaking it moves a rights function, so it waits for a `rights:` PR.
  ["src/features/agent/permissions.ts", "src/features/projects/permissions.ts"],
];

function walk(dir, out) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(ts|tsx|mts|mjs)$/.test(e.name) && !e.name.endsWith(".d.ts") && !/\.test\.tsx?$/.test(e.name)) out.push(p);
  }
  return out;
}

const files = walk(SRC, []);
const known = new Set(files);
const EXTS = ["", ".ts", ".tsx", ".mts", ".mjs", "/index.ts", "/index.tsx"];

function resolve(from, spec) {
  let base;
  if (spec.startsWith("@/")) base = path.join(SRC, spec.slice(2));
  else if (spec.startsWith(".")) base = path.resolve(path.dirname(from), spec);
  else return null;
  for (const e of EXTS) if (known.has(base + e)) return base + e;
  return null;
}

/** The files `file` needs at run time. */
function valueImports(file) {
  const text = readFileSync(file, "utf8");
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const out = new Set();
  const add = (spec) => {
    const to = resolve(file, spec);
    if (to) out.add(to);
  };
  const visit = (n) => {
    if (ts.isImportDeclaration(n) && ts.isStringLiteral(n.moduleSpecifier)) {
      const c = n.importClause;
      const typeOnly =
        c && (c.isTypeOnly || (!c.name && c.namedBindings && ts.isNamedImports(c.namedBindings) && c.namedBindings.elements.length > 0 && c.namedBindings.elements.every((el) => el.isTypeOnly)));
      if (!typeOnly) add(n.moduleSpecifier.text);
    } else if (ts.isExportDeclaration(n) && n.moduleSpecifier && ts.isStringLiteral(n.moduleSpecifier)) {
      const typeOnly = n.isTypeOnly || (n.exportClause && ts.isNamedExports(n.exportClause) && n.exportClause.elements.length > 0 && n.exportClause.elements.every((el) => el.isTypeOnly));
      if (!typeOnly) add(n.moduleSpecifier.text);
    } else if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword && n.arguments[0] && ts.isStringLiteral(n.arguments[0])) {
      add(n.arguments[0].text);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return [...out];
}

const graph = new Map(files.map((f) => [f, valueImports(f)]));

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
