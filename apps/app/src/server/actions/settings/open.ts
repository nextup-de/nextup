"use server";
// /<company>/setup/open. Each action starts with companyAdminOf; the company id is the guard's, never the
// form's. The checks run again on the server before Open: the page's last result is not trusted. A refusal is a
// reason, not a text: the page picks the message.
import { revalidatePath } from "next/cache";
import type { GoLiveCheck } from "@/features/pilot/go-live";
import type { OpenRefusal } from "@/features/pilot/open";
import { openCompany, type GoLiveDeps } from "@/server/read-models/go-live";
import { readBackupStatus } from "@/server/backup-status";
import { mailStatus } from "@/server/mail";
import { sendHeldInvitations, type HeldResult } from "@/server/setup-open";
import { revalidateSetup } from "@/server/setup-paths";
import { z } from "zod";
import { badInput, parseInput } from "../input";
import { type ActionResult, fail, ok } from "@/lib/action-result";
import { companyAdminOf } from "./guard";

type OpenFailure = OpenRefusal | "forbidden" | "changed" | "failed" | "errors.badInput";
export type OpenActionResult = ActionResult<{ invitations: HeldResult }, OpenFailure, { checks?: GoLiveCheck[] }>;
export type ResendResult = ActionResult<{ invitations: HeldResult }, "forbidden" | "failed" | "errors.badInput">;

const SlugInput = z.tuple([z.string()]);

const deps: GoLiveDeps = { mailStatus, readBackupStatus };

function refresh(): void {
  revalidateSetup();
  revalidatePath("/[company]/settings", "layout"); // the menu's pill goes
  revalidatePath("/[company]/settings/members", "page");
  revalidatePath("/[company]/login", "page"); // the notice goes
}

export async function openCompanyAction(slug: string): Promise<OpenActionResult> {
  if (!parseInput(SlugInput, [slug])) return badInput();
  const viewer = await companyAdminOf(slug);
  if (!viewer) return fail("forbidden");
  try {
    const r = await openCompany(viewer.companyId, viewer.userId, new Date(), deps);
    if (!r.ok) return fail(r.reason, r.checks ? { checks: r.checks } : {});
    // The company is open from here on; a mail that fails stays in the queue and the page offers to send again.
    const invitations = await sendHeldInvitations(viewer.companyId, viewer.userId);
    refresh();
    return ok({ invitations });
  } catch {
    return fail("failed");
  }
}

export async function sendInvitationsAgainAction(slug: string): Promise<ResendResult> {
  if (!parseInput(SlugInput, [slug])) return badInput();
  const viewer = await companyAdminOf(slug);
  if (!viewer) return fail("forbidden");
  try {
    const invitations = await sendHeldInvitations(viewer.companyId, viewer.userId);
    refresh();
    return ok({ invitations });
  } catch {
    return fail("failed");
  }
}
