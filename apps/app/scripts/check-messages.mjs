// Message check: `npm run messages -w @nextup/app`, also run by `npm run lint`, so by the required `app` check.
//
// Every key of src/i18n/messages has to be used somewhere in src/. A key counts as used when its full name `ns.key` is in
// a string, or when a template or a joined string can build it (`projectPages.tool${kind}`). A template that leaves the
// whole key open (`settingsAudit.${k}`) uses the keys whose bare name is written anywhere else in src/, whole or as a
// template (`area_${a}`). What no string shows at all is listed in RUNTIME. A key that only tests read is unused: delete it
// in both languages, with its test.
//
// `--list` prints the unused keys, one per line.
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MESSAGES = path.join(ROOT, "src/i18n/messages");

/** Keys (`ns.key`) or beginnings of keys (`ns.start*`) that are only put together at runtime, each with the place that does it. */
const RUNTIME = [
  "settingsAudit.audit_*", // features/audit/index.ts, actionLabelKey: the audit action with _ for its dots
  "settingsAudit.actor_*", // features/audit/index.ts, actorLabelKey: the kind of actor in camel case
];

function walk(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name)) out.push(p);
  }
  return out;
}

const parse = (file) => ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
const nameOf = (n) => (ts.isIdentifier(n) || ts.isStringLiteral(n) ? n.text : null);

/** `ns.key` of one namespace file's English half; a plural pair counts as its shared name. */
function keysOf(file) {
  const keys = new Set();
  const visit = (n) => {
    if (ts.isPropertyAssignment(n) && nameOf(n.name) === "en" && ts.isObjectLiteralExpression(n.initializer)) {
      for (const p of n.initializer.properties) if (p.name) keys.add(nameOf(p.name).replace(/_(?:one|other)$/, ""));
      return;
    }
    ts.forEachChild(n, visit);
  };
  visit(parse(file));
  return [...keys].map((k) => `${path.basename(file, ".ts")}.${k}`);
}

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const strings = new Set();
const words = new Set();
const built = [];
const names = [];
const open = new Set();
const openStart = /^([A-Za-z]+)\.$/;

const pattern = (parts) => new RegExp(`^${parts.map((p) => (p === null ? "[\\w-]*" : escape(p))).join("")}$`);

/** A string with holes (null): a pattern for the keys it can build, an open namespace, or the bare name of a key. */
function addBuilt(parts) {
  const head = parts[0];
  const whole = openStart.exec(head);
  if (whole) open.add(whole[1]);
  else if (/^[A-Za-z]+\./.test(head)) built.push(pattern(parts));
  else if (/^[A-Za-z]\w{2,}$/.test(head)) names.push(pattern(parts));
}

for (const file of walk(path.join(ROOT, "src"))) {
  if (file.startsWith(MESSAGES)) continue;
  const visit = (n) => {
    if (ts.isIdentifier(n)) words.add(n.text);
    else if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) {
      strings.add(n.text);
      for (const w of n.text.match(/\w+/g) ?? []) words.add(w);
      if (ts.isBinaryExpression(n.parent) && n.parent.operatorToken.kind === ts.SyntaxKind.PlusToken && n.parent.left === n) addBuilt([n.text, null]);
    } else if (ts.isTemplateExpression(n) || ts.isTemplateLiteralTypeNode(n)) {
      if (!ts.isTemplateLiteralTypeNode(n)) addBuilt([n.head.text, ...n.templateSpans.flatMap((s) => [null, s.literal.text])]);
    }
    ts.forEachChild(n, visit);
  };
  visit(parse(file));
}

const runtime = (key) => RUNTIME.some((r) => (r.endsWith("*") ? key.startsWith(r.slice(0, -1)) : r === key));
const used = (key) => {
  const dot = key.indexOf(".");
  const [ns, name] = [key.slice(0, dot), key.slice(dot + 1)];
  return strings.has(key) || built.some((re) => re.test(key)) || (open.has(ns) && (words.has(name) || names.some((re) => re.test(name)))) || runtime(key);
};

const all = readdirSync(MESSAGES).filter((f) => f.endsWith(".ts")).flatMap((f) => keysOf(path.join(MESSAGES, f)));
const unused = all.filter((k) => !used(k));
if (process.argv.includes("--list")) console.log(unused.join("\n"));
else if (unused.length > 0) {
  console.error(unused.join("\n"));
  console.error(`\n${unused.length} message key(s) nothing uses. Delete them in both languages, or see the comment at the top of scripts/check-messages.mjs.`);
  process.exit(1);
} else console.log(`All ${all.length} message keys are used.`);
