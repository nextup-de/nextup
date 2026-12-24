// Checks on the flag registry (src/config/flags.ts) that its types cannot make.
import type { FlagDef } from "@/config/flags";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const KEY = /^[a-z][A-Za-z0-9]{1,47}$/;

/**
 * Mistakes in a registry the types can't catch: a key admin couldn't store, a date that isn't one.
 * And a flag that is off for demo companies: they are our test stacks, so they see every feature first.
 */
export function registryProblems(registry: Readonly<Record<string, FlagDef>>): string[] {
  const problems: string[] = [];
  for (const [key, def] of Object.entries(registry)) {
    if (!KEY.test(key)) problems.push(`${key}: the key must be camelCase, 2-48 letters and digits`);
    if (!def.description.trim()) problems.push(`${key}: no description`);
    for (const [field, value] of [["added", def.added], ["removeBy", def.removeBy]] as const) {
      if (!DATE.test(value) || Number.isNaN(Date.parse(value))) problems.push(`${key}: ${field} is not a YYYY-MM-DD date`);
    }
    if (def.removeBy <= def.added) problems.push(`${key}: removeBy must come after added`);
    if (!def.defaults.demo) problems.push(`${key}: the demo default must be on - demo companies are the test stacks`);
  }
  return problems;
}
