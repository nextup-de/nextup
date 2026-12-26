// What the server shows when no database answers (a laptop before the first migration, the build, CI): the built-in demo
// company and the settings pages' sample. The one door from the server and the pages to that content; who writes a demo
// company into a database (server/platform-jobs-sync.ts, demo-identity.ts, scheduler/life.ts) goes to features/demo itself.
import { EMPTY_SEED } from "@/features/company/empty";
import type { Seed } from "@/features/company/types";
import { LOCAL_SEED } from "@/features/demo";
import { SEED } from "@/features/demo/seed";
import { DEMO_GOALS } from "@/features/demo/structure";
import { rowsFromSeed, type Knowledge } from "@/features/knowledge";

export { demoCompanies } from "@/features/demo/admin";
export { DEMO_COMPANIES } from "@/features/demo/companies";
export {
  SAMPLE_CALENDAR, SAMPLE_COMPANY, SAMPLE_FREE_SEATS, SAMPLE_KNOWLEDGE, SAMPLE_ME, SAMPLE_MEMBER_ROWS, SAMPLE_MEMBERS, SAMPLE_RULES, sampleOpenInput,
} from "@/features/demo/settings";

/** The content behind a slug: only acme has any. */
export const sampleSeed = (slug: string): Seed => (slug === "acme" ? LOCAL_SEED : EMPTY_SEED);

/** The demo company's structure as the rows a real company keeps in its tables. */
export function sampleKnowledge(): Knowledge {
  let n = 0;
  return rowsFromSeed(SEED, DEMO_GOALS, () => "demo" + ++n);
}
