"use server";
// /<company>/floor/pair: a shared device enters its pairing code once. No session is needed;
// the code is the proof. Every attempt counts against `floorPair` before anything is looked up.
import { cookies } from "next/headers";
import {
  DEVICE_COOKIE_SECONDS, hashDeviceToken, looksLikePairCode, newDeviceToken, normalizePairCode, signCookieValue,
} from "@/features/floor/codes";
import { FLOOR_DEVICE_COOKIE } from "@/features/floor/cookies";
import type { MessageKey } from "@/i18n";
import { usableAuthSecret } from "@/features/admin/environment";
import { hasDatabase } from "@/lib/db/client";
import { companyBySlug } from "@/lib/db/companies";
import { devicePairByCode, hashFloor, pairDevice } from "@/lib/db/floor";
import { floorPath } from "@/server/floor/raise";
import { secureCookies } from "@/server/issue-session";
import { clientKey, throttle } from "@/server/throttle";
import { z } from "zod";
import { badInput, parseInput } from "./input";

export type PairState = { ok: true; label: string } | { ok: false; error?: MessageKey; message?: string };

const wrong: PairState = { ok: false, error: "floorDevices.pairWrong" };

const PairInput = z.tuple([z.string(), z.string()]);

export async function pairDeviceAction(slug: string, rawCode: string): Promise<PairState> {
  if (!parseInput(PairInput, [slug, rawCode])) return badInput();
  const secret = usableAuthSecret(process.env.AUTH_SECRET);
  if (!hasDatabase() || !secret || typeof slug !== "string") return { ok: false, error: "floorDevices.pairUnavailable" };

  const blocked = await throttle("floorPair", await clientKey());
  if (blocked) return { ok: false, message: blocked };

  const code = normalizePairCode(typeof rawCode === "string" ? rawCode : "");
  if (!looksLikePairCode(code)) return wrong;
  const company = await companyBySlug(slug, { id: true });
  if (!company) return wrong;

  const now = new Date();
  const device = await devicePairByCode(company.id, hashFloor(company.id, code), now);
  if (!device) return wrong;

  const token = newDeviceToken();
  await pairDevice(company.id, device.id, hashDeviceToken(token), now);
  (await cookies()).set(FLOOR_DEVICE_COOKIE, signCookieValue(token, secret), {
    httpOnly: true,
    sameSite: "lax",
    path: floorPath(slug), // where the floor pages read it: /floor when the company is the host
    secure: secureCookies(),
    maxAge: DEVICE_COOKIE_SECONDS,
  });
  return { ok: true, label: device.label };
}
