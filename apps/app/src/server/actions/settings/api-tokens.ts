"use server";
// /<company>/settings/api-tokens. Each action starts with companyAdminOf; the company id is the guard's,
// never the form's. The raw token is returned once, by createTokenAction, and stored nowhere.
import { revalidatePath } from "next/cache";
import { checkToken, expiryOf, isExpiryChoice } from "@/features/api/token-form";
import { companyPrefix } from "@/features/tenant/urls";
import { createToken, listTokens, revokeToken } from "@/lib/db/tokens";
import { settingsActor } from "@/server/audit/record";
import { companyAdminOf } from "./guard";
import { z } from "zod";
import { badInput, parseInput } from "../input";
import { type ActionResult, ok, fail } from "@/lib/action-result";

export type CreateTokenResult = ActionResult<{ token: string }>;
export type RevokeTokenResult = ActionResult;

const CreateInput = z.tuple([z.string(), z.object({ name: z.string(), scopes: z.array(z.string()), expiry: z.string() })]);
const RevokeInput = z.tuple([z.string(), z.string()]);

export async function createTokenAction(
  slug: string,
  input: { name: string; scopes: string[]; expiry: string },
): Promise<CreateTokenResult> {
  if (!parseInput(CreateInput, [slug, input])) return badInput();
  const viewer = await companyAdminOf(slug);
  if (!viewer) return fail("settingsCompany.forbidden");
  const expiry = String(input.expiry);
  if (!isExpiryChoice(expiry)) return fail("settingsApiTokens.errExpiry");
  const live = (await listTokens(viewer.companyId)).filter((t) => !t.revokedAt).map((t) => t.name);
  const checked = checkToken(
    { name: String(input.name ?? ""), scopes: Array.isArray(input.scopes) ? input.scopes.map(String) : [] },
    live,
  );
  if (!checked.ok) return checked;
  try {
    const token = await createToken(viewer.companyId, checked.value.name, checked.value.scopes, {
      createdBy: viewer.userId,
      expiresAt: expiryOf(expiry, new Date()),
      actor: settingsActor(viewer),
    });
    revalidatePath(`${companyPrefix(slug)}/settings/api-tokens`);
    return ok({ token });
  } catch {
    return fail("settingsCompany.auditFailed");
  }
}

export async function revokeTokenAction(slug: string, id: string): Promise<RevokeTokenResult> {
  if (!parseInput(RevokeInput, [slug, id])) return badInput();
  const viewer = await companyAdminOf(slug);
  if (!viewer) return fail("settingsCompany.forbidden");
  try {
    if (!(await revokeToken(viewer.companyId, String(id), settingsActor(viewer)))) return fail("settingsApiTokens.errGone");
  } catch {
    return fail("settingsCompany.auditFailed");
  }
  revalidatePath(`${companyPrefix(slug)}/settings/api-tokens`);
  return ok();
}
