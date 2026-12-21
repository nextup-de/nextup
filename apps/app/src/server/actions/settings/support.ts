"use server";
// /<company>/settings/support-access (SEC-S1, D7). Each action starts with companyAdminOf; the company id is the
// guard's, never the form's. The support code is returned once by grantSupportAction and stored nowhere.
import { revalidatePath } from "next/cache";
import { checkReason, isGrantChoice } from "@/features/admin/support-code";
import { companyPrefix } from "@/features/tenant/urls";
import { getDb } from "@/lib/db/client";
import { endGrant, extendGrant, openGrant } from "@/lib/db/support-grants";
import { companyAdminOf } from "./guard";
import { z } from "zod";
import { badInput, parseInput } from "../input";
import { type ActionResult, ok, fail } from "../result";

export type GrantSupportResult = ActionResult<{ code: string; until: string }>;
export type ExtendSupportResult = ActionResult<{ until: string }>;
export type EndSupportResult = ActionResult;

// The hours and the reason are isGrantChoice's and checkReason's to judge, a NaN from an empty choice included.
const aNumber = z.custom<number>((v) => typeof v === "number");
const GrantInput = z.tuple([z.string(), z.object({ hours: aNumber, reason: z.string() })]);
const ExtendInput = z.tuple([z.string(), z.object({ hours: aNumber })]);
const EndInput = z.tuple([z.string()]);

const refresh = (slug: string) => revalidatePath(`${companyPrefix(slug)}/settings/support-access`);

/** A demo company is NextUp's own to work in: nothing to grant. */
async function isDemo(companyId: string): Promise<boolean> {
  const c = await getDb().company.findUnique({ where: { id: companyId }, select: { stage: true } });
  return !c || c.stage === "demo";
}

export async function grantSupportAction(slug: string, input: { hours: number; reason: string }): Promise<GrantSupportResult> {
  if (!parseInput(GrantInput, [slug, input])) return badInput();
  const viewer = await companyAdminOf(slug);
  if (!viewer) return fail("settingsCompany.forbidden");
  if (await isDemo(viewer.companyId)) return fail("settingsSupport.errDemo");
  const hours = Number(input?.hours);
  if (!isGrantChoice(hours)) return fail("settingsSupport.errHours");
  const reason = checkReason(input?.reason);
  if (!reason.ok) return fail("settingsSupport.errReason");
  try {
    const { grant, code } = await openGrant(viewer.companyId, { hours, reason: reason.value, grantedById: viewer.userId });
    refresh(slug);
    return ok({ code, until: grant.expiresAt.toISOString() });
  } catch {
    return fail("settingsCompany.auditFailed");
  }
}

export async function extendSupportAction(slug: string, input: { hours: number }): Promise<ExtendSupportResult> {
  if (!parseInput(ExtendInput, [slug, input])) return badInput();
  const viewer = await companyAdminOf(slug);
  if (!viewer) return fail("settingsCompany.forbidden");
  if (await isDemo(viewer.companyId)) return fail("settingsSupport.errDemo");
  const hours = Number(input?.hours);
  if (!isGrantChoice(hours)) return fail("settingsSupport.errHours");
  try {
    const grant = await extendGrant(viewer.companyId, hours, new Date(), viewer.userId);
    if (!grant) return fail("settingsSupport.errNone");
    refresh(slug);
    return ok({ until: grant.expiresAt.toISOString() });
  } catch {
    return fail("settingsCompany.auditFailed");
  }
}

export async function endSupportAction(slug: string): Promise<EndSupportResult> {
  if (!parseInput(EndInput, [slug])) return badInput();
  const viewer = await companyAdminOf(slug);
  if (!viewer) return fail("settingsCompany.forbidden");
  try {
    if (!(await endGrant(viewer.companyId, viewer.userId))) return fail("settingsSupport.errNone");
  } catch {
    return fail("settingsCompany.auditFailed");
  }
  refresh(slug);
  return ok();
}
