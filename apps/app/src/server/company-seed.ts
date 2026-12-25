// The content of one company, by its slug: from Company.seedJson when there is a database, from the built-in demo company
// when there is not (build, tests, and `npm run dev` before the first migration).
import type { Seed } from "@/features/company/types";
import { EMPTY_SEED } from "@/features/company/empty";
import { orDemo } from "@/lib/db/client";
import { loadSeed } from "@/lib/db/companies";
import { sampleSeed } from "@/server/sample-company";

export async function seedFor(slug: string): Promise<Seed> {
  return orDemo(
    async () => (await loadSeed(slug)) ?? EMPTY_SEED,
    () => sampleSeed(slug),
  );
}
