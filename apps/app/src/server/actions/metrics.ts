"use server";
// The Dashboard's server side: every action asks companyAdminOf(slug) first and uses the company
// id of that viewer, never one from the caller. A refused call is fail("forbidden").
import { createHash } from "node:crypto";
import { baselineFromCsv } from "@/features/metrics/baseline";
import { breakdownCsv, csvFileName } from "@/features/metrics/csv";
import type { Baseline } from "@/features/metrics/types";
import { workdayOf } from "@/features/clock/calendar";
import { createT } from "@/i18n";
import { localeForUser } from "@/i18n/server";
import { saveBaseline } from "@/server/settings/baseline";
import { loadCalendar } from "@/lib/db/calendar";
import { getDb } from "@/lib/db/client";
import { dashboardData, type DashboardInput } from "@/server/read-models/metrics";
import { recordAudit } from "@/server/audit/record";
import { z } from "zod";
import { badInput, parseInput, textForm, type BadInput } from "./input";
import { type ActionFail, type ActionResult, fail, ok } from "@/lib/action-result";
import { companyAdminOf } from "./settings/guard";
import { formTrimmed } from "@/lib/utils/form";
import { DAY_MS } from "@/lib/utils/time";

const KINDS = ["30d", "quarter", "golive"] as const;
const MAX_CSV_BYTES = 100_000;
const ISO = /^\d{4}-\d{2}-\d{2}$/;

type Forbidden = "forbidden";

// The period kind is cleanInput's to judge. `csv` may be a file and is read either way, so the form check leaves it out.
const ExportInput = z.tuple([z.string(), z.object({ kind: z.string(), unitId: z.string().nullable() }), z.enum(["unit", "role"])]);
const BaselineInput = z.tuple([z.string(), textForm("fromDay", "toDay", "fromDate", "toDate", "source")]);

function cleanInput(input: DashboardInput): DashboardInput {
  return {
    kind: (KINDS as readonly unknown[]).includes(input?.kind) ? input.kind : "30d",
    unitId: typeof input?.unitId === "string" && input.unitId !== "" ? input.unitId : null,
  };
}

export async function exportDashboardCsvAction(
  slug: string,
  input: DashboardInput,
  kind: "unit" | "role",
): Promise<ActionResult<{ name: string; body: string }, Forbidden> | BadInput> {
  if (!parseInput(ExportInput, [slug, input, kind])) return badInput();
  const viewer = await companyAdminOf(slug);
  if (!viewer) return fail("forbidden");
  const [data, locale] = await Promise.all([dashboardData(viewer.companyId, cleanInput(input)), localeForUser(viewer.companyId, viewer.userId)]);
  const rows = kind === "role" ? data.roles : data.units;
  return ok({
    name: csvFileName(kind === "role" ? "roles" : "units", viewer.companySlug, data.fromDate, data.toDate),
    body: breakdownCsv(rows, locale, createT(locale)),
  });
}

/** A refused CSV says why and on which line; the other refusals carry nothing more. */
export type SaveBaselineResult =
  | ActionResult<null, Forbidden | "period" | "source" | "too-large">
  | ActionFail<"csv", { reason: "header" | "key" | "value"; line: number }>
  | BadInput;

/**
 * Fields: `fromDate`, `toDate` (ISO, first and last day of the fixed period; a working-days company), or
 * `fromDay`, `toDay` (a demo company); optional `csv` (text or file) with `source` (its label).
 */
export async function saveBaselineAction(slug: string, form: FormData): Promise<SaveBaselineResult> {
  if (!parseInput(BaselineInput, [slug, form])) return badInput();
  const viewer = await companyAdminOf(slug);
  if (!viewer) return fail("forbidden");
  const companyId = viewer.companyId;

  const company = await getDb().company.findUnique({ where: { id: companyId }, select: { stage: true } });
  if (!company) return fail("forbidden");
  let fromDay: number;
  let toDay: number;
  let fromDate: string | null = null;
  let toDate: string | null = null;
  if (company.stage === "demo") {
    fromDay = Number(formTrimmed(form, "fromDay"));
    toDay = Number(formTrimmed(form, "toDay"));
  } else {
    fromDate = formTrimmed(form, "fromDate");
    toDate = formTrimmed(form, "toDate");
    if (!ISO.test(fromDate) || !ISO.test(toDate)) return fail("period");
    const calendar = await loadCalendar(companyId);
    const at = (iso: string) => new Date(iso + "T12:00:00Z");
    const before = new Date(at(fromDate).getTime() - DAY_MS);
    fromDay = workdayOf(before, calendar) + 1;
    toDay = workdayOf(at(toDate), calendar);
  }
  if (!Number.isInteger(fromDay) || !Number.isInteger(toDay) || fromDay < 1 || fromDay > toDay) return fail("period");

  const imported: Baseline["imported"] = {};
  const raw = form.get("csv");
  const csv = typeof raw === "string" ? raw : raw instanceof File ? await raw.text() : "";
  if (csv.trim() !== "") {
    if (Buffer.byteLength(csv, "utf8") > MAX_CSV_BYTES) return fail("too-large");
    const source = formTrimmed(form, "source");
    if (source === "") return fail("source");
    const parsed = baselineFromCsv(csv);
    if ("error" in parsed) return fail("csv", { reason: parsed.error, line: parsed.line });
    const sha256 = createHash("sha256").update(csv).digest("hex");
    const importedAt = new Date().toISOString();
    for (const [key, value] of Object.entries(parsed.values)) {
      imported[key as keyof Baseline["imported"]] = { value: value as number, source, sha256, importedBy: viewer.userId, importedAt };
    }
  }

  const baseline: Baseline = { fromDay, toDay, fromDate, toDate, imported };
  await saveBaseline(companyId, baseline, viewer.userId, recordAudit);
  return ok();
}
