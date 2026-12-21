"use server";
// The shop-floor actions (plan FLR): raise from an area, sign in with a floor code, sign out.
// No NextUp session is involved; the floor cookies open nothing outside /<slug>/floor (D8, D9).
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { FLOOR_SENT_COOKIE, FLOOR_USER_COOKIE, signFloorCookie } from "@/features/floor/cookies";
import { companyPrefix, servedOverHttps } from "@/features/tenant/urls";
import { companyIdBySlug } from "@/lib/db/companies";
import { floorUserByCode, hashFloor } from "@/lib/db/floor";
import { hasDatabase } from "@/lib/db/mode";
import { floorAddressLimit, floorDeviceOf, floorPath, floorSecret, floorUserFromCookie, raiseFromFloor, type FloorRaiseResult } from "@/server/floor/raise";
import { loadOpenedAt } from "@/server/setup-open";
import { refund, throttle } from "@/server/throttle";
import { z } from "zod";
import { parseInput } from "./input";

const SENT_TTL_SECONDS = 120;
const USER_TTL_SECONDS = 120;

export type FloorRaiseFailure = Extract<FloorRaiseResult, { ok: false }>;
export type FloorSignInResult =
  | { ok: true; name: string }
  | { ok: false; reason: "wrong" | "limited" | "unavailable"; message?: string };

const RaiseInput = z.tuple([z.string(), z.object({ area: z.string(), kind: z.string(), title: z.string(), body: z.string(), nonce: z.string() })]);
const SignInInput = z.tuple([z.string(), z.string()]);
const SignOutInput = z.tuple([z.string()]);

async function companyIdOf(slug: string): Promise<string | null> {
  if (!hasDatabase()) return null;
  return companyIdBySlug(slug);
}

const cookieOptions = (slug: string, maxAge: number) => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: servedOverHttps(),
  path: floorPath(slug),
  maxAge,
});

/** Sends a report. Returns only a failure; a success redirects to the sent page. */
export async function floorRaiseAction(
  slug: string,
  input: { area: string; kind: string; title: string; body: string; nonce: string },
): Promise<FloorRaiseFailure> {
  if (!parseInput(RaiseInput, [slug, input])) return { ok: false, reason: "unknown" };
  const secret = floorSecret();
  const companyId = await companyIdOf(slug);
  if (!secret || !companyId) return { ok: false, reason: "unknown" };

  const jar = await cookies();
  const signedIn = await floorUserFromCookie(companyId);
  const device = await floorDeviceOf(slug, companyId, true);
  const result = await raiseFromFloor(slug, input, signedIn ? { userId: signedIn.id } : "anonymous", device);
  if (!result.ok) return result;

  if (result.reference !== null) {
    const exp = Math.floor(Date.now() / 1000) + SENT_TTL_SECONDS;
    const claims = { ref: result.reference, role: result.roleTitle, named: signedIn !== null, exp };
    jar.set(FLOOR_SENT_COOKIE, signFloorCookie(claims, secret), cookieOptions(slug, SENT_TTL_SECONDS));
  }
  jar.delete({ name: FLOOR_USER_COOKIE, path: floorPath(slug) });
  revalidatePath("/" + slug, "layout");
  revalidatePath("/", "layout");
  redirect(`${companyPrefix(slug)}/floor/sent`);
}

/** A six-digit floor code opens a two-minute floor sign-in for the person it was issued to. */
export async function floorSignInAction(slug: string, code: string): Promise<FloorSignInResult> {
  if (!parseInput(SignInInput, [slug, code])) return { ok: false, reason: "unavailable" };
  const secret = floorSecret();
  const companyId = await companyIdOf(slug);
  if (!secret || !companyId) return { ok: false, reason: "unavailable" };
  if (!(await loadOpenedAt(companyId))) return { ok: false, reason: "unavailable" }; // closed until opened

  const device = await floorDeviceOf(slug, companyId, true);
  const limited = (await throttle("floorCode", device.key)) ?? (await floorAddressLimit("floorCodeAddress", device.key));
  if (limited) return { ok: false, reason: "limited", message: limited };

  // A wrong code and a deactivated member look the same (D9).
  if (!/^\d{6}$/.test(code)) return { ok: false, reason: "wrong" };
  // The company's budget of wrong codes, from every device and address: counted before the lookup, given back
  // for a right one, so a guess spread over many addresses still ends.
  const companyLimited = await throttle("floorCodeAll", companyId);
  if (companyLimited) return { ok: false, reason: "limited", message: companyLimited };
  const user = await floorUserByCode(companyId, hashFloor(companyId, code));
  if (!user) return { ok: false, reason: "wrong" };
  await refund("floorCodeAll", companyId);

  const exp = Math.floor(Date.now() / 1000) + USER_TTL_SECONDS;
  const value = signFloorCookie({ cid: companyId, uid: user.id, exp }, secret);
  (await cookies()).set(FLOOR_USER_COOKIE, value, cookieOptions(slug, USER_TTL_SECONDS));
  return { ok: true, name: user.name };
}

export async function floorSignOutAction(slug: string): Promise<void> {
  if (!parseInput(SignOutInput, [slug])) return;
  (await cookies()).delete({ name: FLOOR_USER_COOKIE, path: floorPath(slug) });
  revalidatePath("/" + slug, "layout");
}
