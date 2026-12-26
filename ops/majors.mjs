#!/usr/bin/env node
// Which packages are a major version behind? Dependabot leaves majors out on purpose (.github/dependabot.yml: they are upgraded by hand), so
// without this nobody hears of them. .github/workflows/majors.yml runs it once a month and keeps one issue with the list.
//
//   npm outdated --json | node ops/majors.mjs      prints the list as Markdown, or nothing when there is none
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

/** The number that breaks: the major, or for 0.x the minor (npm's own rule for ^). */
const breaking = (version) => {
  const [major, minor] = version.split("-")[0].split(".").map(Number);
  return major === 0 ? [0, minor] : [major, 0];
};

/** From `npm outdated --json`: [{ name, have, latest }], sorted by name. A package used by several workspaces comes as a list. */
export function majorsBehind(outdated) {
  return Object.entries(outdated).flatMap(([name, entry]) => {
    const { current, wanted, latest } = Array.isArray(entry) ? entry[0] : entry;
    const have = current ?? wanted;
    if (!have || !latest) return [];
    const [a, b] = [breaking(have), breaking(latest)];
    return b[0] > a[0] || (b[0] === a[0] && b[1] > a[1]) ? [{ name, have, latest }] : [];
  }).sort((x, y) => x.name.localeCompare(y.name));
}

export const asMarkdown = (rows) => (rows.length === 0 ? "" : [
  "These packages have a newer major version. Dependabot does not open a PR for them: read the release notes, then upgrade by hand, one PR each, or leave it.",
  "", "| Package | We have | Newest |", "|---|---|---|",
  ...rows.map((r) => `| [${r.name}](https://www.npmjs.com/package/${r.name}) | ${r.have} | ${r.latest} |`),
].join("\n") + "\n");

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.stdout.write(asMarkdown(majorsBehind(JSON.parse(readFileSync(0, "utf8") || "{}"))));
}
