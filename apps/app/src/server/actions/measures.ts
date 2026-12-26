"use server";
// A KPI file becomes the measure of an open check. The file's text is read and dropped:
// the event keeps its name, its sha256 and its row count, nothing else. Hash and name identify the
// file only - they prove neither the numbers nor where the file came from, so the measure stays
// unconfirmed until a second person confirms it.
import { createHash } from "node:crypto";
import { getViewerFor } from "@/features/auth/session";
import { newId } from "@/features/cases/events";
import { reduce } from "@/features/cases/reducer";
import { seedFor } from "@/server/company-seed";
import { parseKpiCsv, pickForCheck } from "@/features/projects/measure-import";
import { loadLogAround } from "@/lib/db/events";
import { z } from "zod";
import { appendEventAction } from "./events";
import { badInput, parseInput, type BadInput } from "./input";
import { type ActionResult, fail, ok } from "@/lib/action-result";

export type ImportCode = "too-large" | "no-rows" | "no-metric" | "not-allowed" | "closed-check";
export type ImportOutcome = ActionResult<{ value: number; date: string }, ImportCode> | BadInput;

const MAX_BYTES = 1024 * 1024;
const ImportInput = z.tuple([z.string(), z.string(), z.number(), z.object({ name: z.string(), text: z.string() })]);

export async function importMeasuresAction(
  slug: string,
  projectId: string,
  check: number,
  file: { name: string; text: string },
): Promise<ImportOutcome> {
  if (!parseInput(ImportInput, [slug, projectId, check, file])) return badInput();
  if (Buffer.byteLength(file.text, "utf8") > MAX_BYTES) return fail("too-large");
  const viewer = await getViewerFor(slug);
  if (!viewer) return fail("not-allowed");

  // The project's part of the log is enough to read its baseline and checks (lib/db/events.ts loadLogAround).
  const seed = await seedFor(slug);
  const state = reduce(seed, await loadLogAround(viewer.companyId, seed, [projectId]));
  const project = state.projects.find((p) => p.id === projectId);
  if (!project) return fail("not-allowed");

  const { rows } = parseKpiCsv(file.text);
  if (rows.length === 0) return fail("no-rows");
  const metric = project.baseline && !project.baseline.none ? project.baseline.metric : null;
  const picked = metric ? pickForCheck(rows, metric) : null;
  if (!picked) return fail("no-metric");

  const sha256 = createHash("sha256").update(file.text, "utf8").digest("hex");
  const result = await appendEventAction({
    slug,
    id: newId("e"),
    type: "project.measured",
    target: projectId,
    payload: { check, value: picked.value, source: { kind: "import", file: file.name.slice(0, 200), sha256, rows: rows.length } },
  });
  if (result.ok) return ok({ value: picked.value, date: picked.date });

  const c = project.checks.find((x) => x.check === check);
  const open = c !== undefined && !c.measured && state.day >= c.opensDay;
  return fail(open ? "not-allowed" : "closed-check");
}
