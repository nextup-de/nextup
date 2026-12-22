// Comment check: `npm run comments -w @nextup/app`, also run by `npm run lint`, so by the required `app` check.
//
// 1. Damage from an automatic clean-up, in src/ and tests/: a line holding only `;`, and a comment line that starts with
//    the punctuation of a sentence whose words are gone (`//. Pure.`, `* : they keep it`).
// 2. Plan codes in the comments of src/: the name of a plan, a task or a numbered decision. A reader of the code cannot
//    look them up; write the reason in words. Files whose changes need Kevin's yes are left out until he touches them.
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Rights and sign-in code (CLAUDE.md › Ownership): not edited for a comment alone. */
const NOT_OURS = /^src\/(?:features\/auth\/|config\/roles\.ts|proxy\.ts|features\/projects\/(?:views|confirm)\.ts|features\/.*\/?(?:permissions|rights|visibility)\.ts)/;

const LONE_SEMICOLON = /^\s*;+\s*$/;
const BROKEN_START = /^\s*(?:\/\/+|\/\*+|\*)\s*[.,;:)](?:\s|$)/;

const AREAS = "ADM|AGT|AIB|CLK|CNX|EID|FIL|FLR|FX|GAT|GDP|HD|IDN|INB|ITC|JSY|LNG|LOOP|MET|MOV|NOR|NTF|OVL|PAGES|PIL|REG|REM|REQ|RES|SEC|SEE|SET|TMS|TST|UIP|VIS";
const CODES = [
  /\b[Pp]lans? [A-Z]{3}\b/, // plan and three capitals
  new RegExp(`\\b(?:${AREAS})(?:-[A-Z]{1,2}\\d|[ /]?D\\d+|\\d+)`), // an area with a task or decision number
  /\b(?:AGT|CLK|GAT|LNG|MOV|NOR|OVL|RES|SEE)\b/, // an area alone
  /\bD\d{1,2}\b/, // a decision
  /\bQ\d{1,2}\.\d{1,2}\b/, // an answered question
  /\bP\d\.\d\b/, // a step of the process map
  /[(,] ?(?:[IKR]\d)\)/, // a finding, in brackets
];
/** Frames of the Paper file are named like decisions (C1, D2); they can be looked up. */
const PAPER_FRAME = /\b(?:Paper|frames?)\b/;

function walk(dir, out) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(?:ts|tsx|mts|mjs|css)$/.test(e.name)) out.push(p);
  }
  return out;
}

/** The comments of a file as [offset, text]. TypeScript is parsed, so `//` inside a string or a URL is not one. */
function comments(file, text) {
  if (file.endsWith(".css")) return [...text.matchAll(/\/\*[\s\S]*?\*\//g)].map((m) => [m.index, m[0]]);
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const found = new Map();
  const visit = (n) => {
    if (n.kind !== ts.SyntaxKind.JsxText) {
      const ranges = [...(ts.getLeadingCommentRanges(text, n.pos) ?? []), ...(ts.getTrailingCommentRanges(text, n.end) ?? [])];
      for (const r of ranges) found.set(r.pos, text.slice(r.pos, r.end));
    }
    n.getChildren(sf).forEach(visit);
  };
  visit(sf);
  return [...found];
}

const problems = [];
const files = [...walk(path.join(ROOT, "src"), []), ...walk(path.join(ROOT, "tests"), [])];
for (const file of files) {
  const name = path.relative(ROOT, file).split(path.sep).join("/");
  const text = readFileSync(file, "utf8");
  text.split("\n").forEach((l, i) => {
    if (LONE_SEMICOLON.test(l)) problems.push(`${name}:${i + 1}: a line holding only ";"`);
  });
  const codes = name.startsWith("src/") && !NOT_OURS.test(name);
  for (const [at, comment] of comments(file, text)) {
    const first = text.slice(0, at).split("\n").length;
    comment.split("\n").forEach((l, i) => {
      if (BROKEN_START.test(l)) problems.push(`${name}:${first + i}: the sentence lost its start: ${l.trim()}`);
      const code = codes && !PAPER_FRAME.test(l) ? CODES.map((re) => re.exec(l.replace(/docs\/\S+\.md/g, ""))?.[0]).find(Boolean) : undefined;
      if (code) problems.push(`${name}:${first + i}: plan code "${code.replace(/^[(,] ?|\)$/g, "")}", say it in words: ${l.trim()}`);
    });
  }
}

if (problems.length > 0) {
  console.error(problems.join("\n"));
  console.error(`\n${problems.length} comment problem(s). See the comment at the top of scripts/check-comments.mjs.`);
  process.exit(1);
}
console.log(`No broken comments or plan codes in ${files.length} files.`);
