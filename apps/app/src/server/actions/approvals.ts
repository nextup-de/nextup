"use server";
// The page's answer of an approval step (plan GAT, D22, D32). The settling itself - one transaction under the case's lock - is server/approvals-settle.ts,
// which is not a server action: it trusts the company and the actor it is given, and this action gives it the ones the session names.
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getViewerFor } from "@/features/auth/session";
import { CHANGE_IF_MAX, NO_CATEGORIES, REASON_MAX } from "@/features/cases/no";
import { CONDITIONS_MAX } from "@/features/approvals/types";
import { createT } from "@/i18n";
import { getLocale } from "@/i18n/server";
import { hasDatabase } from "@/lib/db/client";
import { REQUEST_ID, settleApproval, type ApprovalAnswerInput, type SettleResult } from "@/server/approvals-settle";
import { kickJira } from "@/server/jira-sync";

export type { ApprovalAnswerInput,   SettleResult } from "@/server/approvals-settle";

const NoCategorySchema = z.enum(NO_CATEGORIES);
const Input = z.object({
  runId: z.string().min(1).max(100),
  stepId: z.string().min(1).max(120),
  dueRev: z.number().int().min(0).max(1000),
  approvalAnswer: z.enum(["yes", "conditions", "back", "no"]),
  reason: z.string().max(REASON_MAX).optional(),
  conditions: z.string().max(CONDITIONS_MAX * 2).optional(),
  present: z.number().optional(),
  category: NoCategorySchema.optional(),
  changeIf: z.string().max(CHANGE_IF_MAX * 2).optional(),
  revisitDay: z.number().int().optional(),
  duplicateOf: z.string().max(100).optional(),
  requestId: z.string().regex(REQUEST_ID),
});

/**
 * The page's answer of an approval step: the signed-in person answers `input.stepId` of run `input.runId`, as it stood at revision `input.dueRev`. One request
 * id per submit: a retry returns what the first one committed (`duplicate: true`), never a second row.
 */
export async function answerApprovalAction(slug: string, caseId: string, input: ApprovalAnswerInput): Promise<SettleResult> {
  const locale = await getLocale();
  const t = createT(locale);
  if (!hasDatabase()) return { ok: false, error: t("cases.actionNoDatabase") };
  const parsed = Input.safeParse(input);
  if (!parsed.success || typeof slug !== "string" || typeof caseId !== "string" || caseId === "" || caseId.length > 64) return { ok: false, error: t("cases.actionBadEvent") };
  const viewer = await getViewerFor(slug);
  if (!viewer) return { ok: false, error: t("cases.actionSessionExpired") };
  const result = await settleApproval(viewer.companyId, caseId, parsed.data, { userId: viewer.userId, role: viewer.role, name: viewer.name, handle: viewer.handle }, { locale });
  if (result.ok && !result.duplicate) {
    if (result.settled !== null) kickJira(slug);
    revalidatePath("/" + slug, "layout");
    revalidatePath("/", "layout"); // subdomain mode: the company is the host, so the path has no slug
  }
  return result;
}
