// Reads of tables that grow with a company's data (people, seats, events, cases, logs) never take every row in one
// query. A caller that needs every row pages through them with a cursor, PAGE_SIZE rows a query; a caller that
// needs only some says how many with `take` and a named constant. A findMany with neither says why on the line
// above: `// small table: why` (settings, roles, flags, the companies of a stack), `// bounded: why` (the ids it was
// given, one person's rows) or `// all rows: why`. A query left in a loop says why too: `// sequential: why`.

/** Rows one query of readAll reads. */
const PAGE_SIZE = 2000;

/** What readAll spreads into the findMany: the first page, or the rows after the cursor. */
export type Page<C> = { take: number; skip?: number; cursor?: C };

/** The cursor of a row whose primary key is `id`. */
export const byId = (row: { id: string }): { id: string } => ({ id: row.id });

/**
 * Every row `read` finds, PAGE_SIZE at a time, in the order it asks for. `read` spreads the page into its findMany
 * (`...page`), selects the key `cursorOf` reads, and orders by something that ends in that unique key, so no row is
 * read twice or left out. The result is the one findMany without paging would have given.
 */
export async function readAll<T, C>(read: (page: Page<NoInfer<C>>) => Promise<T[]>, cursorOf: (row: T) => C, size: number = PAGE_SIZE): Promise<T[]> {
  const all: T[] = [];
  let page: Page<C> = { take: size };
  for (;;) {
    const rows = await read(page);
    for (const r of rows) all.push(r);
    if (rows.length < size) return all;
    page = { take: size, skip: 1, cursor: cursorOf(rows[rows.length - 1]) };
  }
}
