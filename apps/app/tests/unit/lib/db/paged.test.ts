import { describe, expect, it } from "vitest";
import { byId, readAll, type Page } from "@/lib/db/paged";

// A table of `n` rows read the way Prisma reads with take, skip and a cursor on `id`.
function table(n: number) {
  const rows = Array.from({ length: n }, (_, i) => ({ id: `r${String(i).padStart(4, "0")}` }));
  const pages: Page<{ id: string }>[] = [];
  const read = async (page: Page<{ id: string }>) => {
    pages.push(page);
    const from = page.cursor ? rows.findIndex((r) => r.id === page.cursor?.id) + (page.skip ?? 0) : 0;
    return rows.slice(from, from + page.take);
  };
  return { rows, pages, read };
}

describe("readAll", () => {
  it("returns every row once, in order, a page at a time", async () => {
    const t = table(7);
    expect(await readAll(t.read, byId, 3)).toEqual(t.rows);
    expect(t.pages).toEqual([{ take: 3 }, { take: 3, skip: 1, cursor: { id: "r0002" } }, { take: 3, skip: 1, cursor: { id: "r0005" } }]);
  });

  it("asks once more after a full last page and stops at the empty one", async () => {
    const t = table(6);
    expect(await readAll(t.read, byId, 3)).toEqual(t.rows);
    expect(t.pages).toHaveLength(3);
  });

  it("reads an empty table with one query", async () => {
    const t = table(0);
    expect(await readAll(t.read, byId, 3)).toEqual([]);
    expect(t.pages).toEqual([{ take: 3 }]);
  });
});
