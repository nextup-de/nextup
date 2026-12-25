"use server";
// /<company>/settings/go-live: the Agreements card. A company admin records each agreement signed
// outside the software, or that it is not needed. The company id is the guard's, never the form's. A refusal
// is a reason, not a text: the card picks the message.
import { revalidatePath } from "next/cache";
import { parseAgreement, type AgreementError, type AgreementInput } from "@/features/pilot/agreements";
import { companyPrefix } from "@/features/tenant/urls";
import { recordAgreement } from "@/server/settings/agreements";
import { revalidateSetup } from "@/server/setup-paths";
import { z } from "zod";
import { badInput, parseInput, type BadInput } from "../input";
import { type ActionResult, fail, ok } from "@/lib/action-result";
import { companyAdminOf } from "./guard";

export type AgreementResult = ActionResult<null, AgreementError | "forbidden" | "failed"> | BadInput;

// The fields' values are parseAgreement's to judge; here only that they come as one plain object.
const RecordInput = z.tuple([z.string(), z.record(z.string(), z.unknown())]);

export async function recordAgreementAction(slug: string, input: AgreementInput): Promise<AgreementResult> {
  if (!parseInput(RecordInput, [slug, input])) return badInput();
  const viewer = await companyAdminOf(slug);
  if (!viewer) return fail("forbidden");
  const parsed = parseAgreement(input, new Date());
  if (!parsed.ok) return fail(parsed.error);
  try {
    await recordAgreement(viewer.companyId, viewer.userId, parsed.fields);
  } catch {
    return fail("failed");
  }
  revalidatePath(`${companyPrefix(slug)}/settings/go-live`);
  revalidateSetup(); // the Open step and the overview count the check
  return ok();
}
