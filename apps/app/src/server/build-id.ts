// Which build of the app this process serves. A page made by another one is loaded anew: its server actions are gone (server/shell-data.ts).
import { readFileSync } from "node:fs";
import path from "node:path";

let known: string | undefined;

/** The id `next build` wrote; "" where there is none (`next dev`, tests). */
export function buildId(): string {
  if (known !== undefined) return known;
  try {
    known = readFileSync(path.join(process.cwd(), ".next", "BUILD_ID"), "utf8").trim();
  } catch {
    known = "";
  }
  return known;
}
