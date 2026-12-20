// The authenticator code at a door that already knows who is signing in (the manager login, /admin).
// Review of 18 Dec 2026, finding 3: the login code's company-wide slot is given back before this
// check, so the TOTP has its own brake per person, and a code works once - the step it belongs to
// is stored and the same step or an older one is refused.
//
// Not a "use server" module: a helper the actions call, not an action itself.
import { totpStepMatched } from "@/features/auth/totp";
import { getDb } from "@/lib/db/client";
import { forgive, throttle } from "@/server/throttle";

export type TotpCheck = { ok: true } | { ok: false; limited?: string };

/**
 * Checks `given` against the person's plain secret at `now`. Every try counts against the person's
 * budget (bucket totpUser); a right code that was not used before clears it and claims its step.
 */
export async function checkTotp(user: { id: string; companyId: string }, secret: string, given: string, now: number): Promise<TotpCheck> {
  const limited = await throttle("totpUser", user.id);
  if (limited) return { ok: false, limited };
  const step = totpStepMatched(secret, given, now);
  if (step === null) return { ok: false };
  if (!(await claimTotpStep(user, step))) return { ok: false };
  await forgive("totpUser", user.id);
  return { ok: true };
}

/** The step of a right code, stored only when it is newer than the last one used: false = used before. */
export async function claimTotpStep(user: { id: string; companyId: string }, step: number): Promise<boolean> {
  const r = await getDb().user.updateMany({
    where: { id: user.id, companyId: user.companyId, OR: [{ totpLastStep: null }, { totpLastStep: { lt: step } }] },
    data: { totpLastStep: step },
  });
  return r.count === 1;
}
