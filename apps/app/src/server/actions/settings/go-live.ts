"use server";
// /<company>/settings/go-live (PIL D8). Each action starts with companyAdminOf; the company id is the guard's,
// never the form's. The checks run again on the server before a move: the page's last result is not trusted.
// A refusal is a reason, not a text: the page (PIL-B1) picks the message.
import { revalidatePath } from "next/cache";
import type { Stage } from "@/features/admin/stages";
import type { GoLiveCheck } from "@/features/pilot/go-live";
import { companyPrefix } from "@/features/tenant/urls";
import { runGoLiveChecks, moveStage, type GoLiveDeps } from "@/server/read-models/go-live";
import { readBackupStatus } from "@/server/backup-status";
import { mailStatus } from "@/server/mail";
import { z } from "zod";
import { badInput, parseInput } from "../input";
import { type ActionResult, fail, ok } from "../result";
import { companyAdminOf } from "./guard";

type GoLiveFailure = "forbidden" | "refused" | "closed" | "blocked" | "changed" | "failed" | "errors.badInput";
export type CheckGoLiveResult = ActionResult<{ checks: GoLiveCheck[]; at: string }, GoLiveFailure>;
export type MoveStageResult = ActionResult<{ stage: Stage }, GoLiveFailure, { checks?: GoLiveCheck[] }>;

const CheckInput = z.tuple([z.string()]);
// The stage is the action's to judge ("refused"); here only that it is text.
const MoveInput = z.tuple([z.string(), z.string()]);

const deps: GoLiveDeps = { mailStatus, readBackupStatus };
const refresh = (slug: string) => revalidatePath(`${companyPrefix(slug)}/settings/go-live`);

export async function checkGoLiveAction(slug: string): Promise<CheckGoLiveResult> {
  if (!parseInput(CheckInput, [slug])) return badInput();
  const viewer = await companyAdminOf(slug);
  if (!viewer) return fail("forbidden");
  const now = new Date();
  try {
    return ok({ checks: await runGoLiveChecks(viewer.companyId, now, deps), at: now.toISOString() });
  } catch {
    return fail("failed");
  }
}

export async function moveStageAction(slug: string, to: string): Promise<MoveStageResult> {
  if (!parseInput(MoveInput, [slug, to])) return badInput();
  const viewer = await companyAdminOf(slug);
  if (!viewer) return fail("forbidden");
  if (to !== "pilot" && to !== "sandbox") return fail("refused");
  try {
    const r = await moveStage(viewer.companyId, to, viewer.userId, new Date(), deps);
    if (!r.ok) return fail(r.reason, r.checks ? { checks: r.checks } : {});
    refresh(slug);
    return ok({ stage: r.to });
  } catch {
    return fail("failed");
  }
}
