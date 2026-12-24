// The built-in demo company, and the template a new company is created from. Pure: a company's own content is loaded by
// server/company-seed.ts.
import { EMPTY_SEED } from "@/features/company/empty";
import type { Seed } from "@/features/company/types";
import { localDemoSeed } from "./identity";
import { SEED } from "./seed";

/** The built-in seed with its structure as rows and its content on seat and user ids. */
export const LOCAL_SEED: Seed = localDemoSeed(SEED);

/** The content a brand-new company starts from. `demo` clones acme; `empty` is a bare install. */
export function seedTemplate(kind: "demo" | "empty"): Seed {
  return kind === "demo" ? SEED : EMPTY_SEED;
}

export type { Seed } from "@/features/company/types";
