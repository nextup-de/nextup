"use server";
// /<company>/setup: "We do not use this" and "Use it after all" on the optional lines of phases 2 and 3.
// A stack admin only, as the phases they act on; the company id is the guard's, never the form's. A decision
// is an audit row and nothing else: it never opens or blocks anything.
import { cleanReason, isDeclinable } from "@/features/settings/declined";
import { declineSystem, reopenSystem } from "@/server/settings/declined";
import { setupPersonOf } from "@/server/setup-overview";
import { revalidateSetup } from "@/server/setup-paths";
import { z } from "zod";
import { badInput, parseInput, type BadInput } from "../input";
import { type ActionResult, fail, ok } from "@/lib/action-result";

type DeclineFailure = "forbidden" | "system" | "reason" | "failed";
export type DeclineResult = ActionResult<null, DeclineFailure> | BadInput;

const DeclineInput = z.tuple([z.string(), z.string(), z.string()]);
const ReopenInput = z.tuple([z.string(), z.string()]);

async function stackAdminOf(slug: string) {
  const person = await setupPersonOf(slug);
  return person?.stackAdmin ? person.viewer : null;
}

export async function declineSystemAction(slug: string, system: string, reason: string): Promise<DeclineResult> {
  if (!parseInput(DeclineInput, [slug, system, reason])) return badInput();
  const viewer = await stackAdminOf(slug);
  if (!viewer) return fail("forbidden");
  if (!isDeclinable(system)) return fail("system");
  const why = cleanReason(reason);
  if (!why) return fail("reason");
  try {
    await declineSystem(viewer.companyId, viewer.userId, system, why);
  } catch {
    return fail("failed");
  }
  revalidateSetup();
  return ok();
}

export async function reopenSystemAction(slug: string, system: string): Promise<DeclineResult> {
  if (!parseInput(ReopenInput, [slug, system])) return badInput();
  const viewer = await stackAdminOf(slug);
  if (!viewer) return fail("forbidden");
  if (!isDeclinable(system)) return fail("system");
  try {
    await reopenSystem(viewer.companyId, viewer.userId, system);
  } catch {
    return fail("failed");
  }
  revalidateSetup();
  return ok();
}
