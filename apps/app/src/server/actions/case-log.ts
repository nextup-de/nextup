"use server";
// One case outside the window: the page asks for it, the server checks the viewer may open it.
import { logFromRows } from "@/features/cases/persist";
import type { CaseEvent } from "@/features/cases/events";
import type { SeedCase, ViewerFacts } from "@/features/company/types";
import type { SeedProject } from "@/features/projects/types";
import { getViewerFor } from "@/features/auth/session";
import { veilFor } from "@/server/veil";
import { loadCaseFor } from "@/lib/db/viewer-log";
import { seedFor } from "@/server/company-seed";
import { z } from "zod";
import { parseInput } from "./input";

export type CaseLogResult =
  | { ok: true; events: CaseEvent[]; seedCase: SeedCase | null; seedProjects: SeedProject[]; facts: ViewerFacts }
  | { ok: false };

const LogInput = z.tuple([z.string(), z.string()]);

export async function loadCaseLog(slug: string, caseId: string): Promise<CaseLogResult> {
  if (!parseInput(LogInput, [slug, caseId])) return { ok: false };
  const viewer = await getViewerFor(slug);
  if (!viewer) return { ok: false };
  try {
    const who = { userId: viewer.userId, role: viewer.role };
    const got = await loadCaseFor(viewer.companyId, who, caseId);
    if (!got) return { ok: false };
    // What leaves the server: people under a handle carry the id made for this idea (features/cases/veil/).
    const mine = { cases: got.seedCase ? [got.seedCase] : [], ideas: [], projects: got.seedProjects, personas: [] };
    const { events, seed, facts } = await veilFor(viewer.companyId, who, logFromRows(got.events, 0).events, mine, await seedFor(slug));
    return { ok: true, events, seedCase: seed.cases[0] ?? null, seedProjects: seed.projects ?? [], facts };
  } catch {
    return { ok: false };
  }
}
