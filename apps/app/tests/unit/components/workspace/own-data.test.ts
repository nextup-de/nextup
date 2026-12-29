// A page on the list of components/workspace/ownData.ts is not loaded again after a write. So it may read nothing on the server that a write
// changes: whoever adds a read to one of them has to take it off the list, or show here why a write leaves it as it was.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { changesUnseen, hasOwnData } from "@/components/workspace/ownData";

const ROOT = path.resolve(__dirname, "../../../../src/app/[company]/(app)");
/** Reads of the pages an open tab does not load every minute: what they give is in the mark (tests/db/viewer-changes.test.ts) or in the page stamp (tests/db/page-stamp.test.ts). */
const STAMPED = new Set(["@/lib/db/client", "@/lib/db/viewer-log", "@/lib/db/notices", "@/server/read-models/raiser-active"]);
/** What these pages may ask the server: who is signed in, whether they may open the idea, and what is in the change mark or in no event. */
const HARMLESS = new Set([
  "@/lib/db/client", "@/lib/db/viewer-log", // mayOpen: a write that changes the answer loads the page (server/shell-news.ts)
  "@/lib/db/notices", // the viewer's notices are in the change mark
  "@/server/read-models/raiser-active", "@/lib/db/companies", "@/lib/db/integrations", // people and Jira's switch: settings, not events
]);
const pages = (readdirSync(ROOT, { recursive: true }) as string[]).filter((f) => path.basename(f) === "page.tsx")
  .map((f) => ({ file: f, at: "/" + path.dirname(f).replace(/^\.$/, "").replace(/\[\w+\]/g, "some-id") }));

describe("the pages a write does not load again", () => {
  it("read nothing on the server that a write changes", () => {
    const drawn = pages.filter((p) => !hasOwnData(p.at));
    expect(drawn.length).toBeGreaterThan(12);
    for (const { file, at } of drawn) {
      const reads = [...readFileSync(path.join(ROOT, file), "utf8").matchAll(/from "(@\/(?:lib\/db|server)\/[^"]+)"/g)].map((m) => m[1]);
      expect(reads.filter((r) => !HARMLESS.has(r)), at).toEqual([]);
    }
  });

  it("knows the pages that read their own, and any it has not heard of", () => {
    for (const at of ["/decisions", "/dashboard", "/dashboard/kpis", "/forms/f1", "/people/u1", "/profile", "/reports", "/settings/audit", "/new-page"]) expect(hasOwnData(at), at).toBe(true);
    for (const at of ["/", "/inbox", "/inbox/", "/idea", "/ideas", "/projects/p1", "/cases/c1"]) expect(hasOwnData(at), at).toBe(false);
  });

  it("are loaded every minute only when they read what no stamp covers", () => {
    const quiet = pages.filter((p) => !changesUnseen(p.at));
    expect(quiet.length).toBeGreaterThan(10);
    for (const { file, at } of quiet) {
      const reads = [...readFileSync(path.join(ROOT, file), "utf8").matchAll(/from "(@\/(?:lib\/db|server)\/[^"]+)"/g)].map((m) => m[1]);
      expect(reads.filter((r) => !STAMPED.has(r)), at).toEqual([]);
    }
    for (const at of ["/projects/p1", "/projects/p1/", "/dashboard", "/settings/audit", "/new-page"]) expect(changesUnseen(at), at).toBe(true);
    for (const at of ["/idea", "/inbox", "/feed", "/projects", "/raise"]) expect(changesUnseen(at), at).toBe(false);
  });
});
