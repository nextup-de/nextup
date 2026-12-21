"use server";
// The KPI report's server side (MET D19, D20, D21): every action asks companyAdminOf(slug) first and uses the
// company id of that viewer, never one from the caller. A refused call is fail("forbidden").
import { kpisCsv } from "@/components/metrics/kpi-view";
import { csvFileName } from "@/features/metrics/csv";
import { createT } from "@/i18n";
import { localeForUser } from "@/i18n/server";
import type { KpiPeriodKind, KpisData } from "@/features/metrics/types";
import { kpisData } from "@/server/read-models/pilot-report";
import { z } from "zod";
import { badInput, parseInput, type BadInput } from "./input";
import { type ActionResult, fail, ok } from "./result";
import { companyAdminOf } from "./settings/guard";

const KINDS = ["year", "lastYear", "golive"] as const;
type Forbidden = "forbidden";

export type KpisInput = { kind: KpiPeriodKind };

// The kind is cleanKind's to judge; here only that it comes as text in one plain object.
const KpisArgs = z.tuple([z.string(), z.object({ kind: z.string() })]);

const cleanKind = (input: KpisInput): KpiPeriodKind => ((KINDS as readonly unknown[]).includes(input?.kind) ? input.kind : "year");

export async function loadKpisAction(slug: string, input: KpisInput): Promise<ActionResult<KpisData, Forbidden> | BadInput> {
  if (!parseInput(KpisArgs, [slug, input])) return badInput();
  const viewer = await companyAdminOf(slug);
  if (!viewer) return fail("forbidden");
  return ok(await kpisData(viewer.companyId, cleanKind(input)));
}

export async function exportKpisCsvAction(slug: string, input: KpisInput): Promise<ActionResult<{ name: string; body: string }, Forbidden> | BadInput> {
  if (!parseInput(KpisArgs, [slug, input])) return badInput();
  const viewer = await companyAdminOf(slug);
  if (!viewer) return fail("forbidden");
  const [data, locale] = await Promise.all([kpisData(viewer.companyId, cleanKind(input)), localeForUser(viewer.companyId, viewer.userId)]);
  return ok({
    name: csvFileName("nextup-kpis", viewer.companySlug, data.fromDate, data.toDate),
    body: kpisCsv(data.zi, locale, createT(locale), data.projectsOn),
  });
}
