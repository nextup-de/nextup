"use server";
// The status page's actions (plan FLR, D8, D12). The reference travels in the POST body only, never in a URL.
import { revalidatePath } from "next/cache";
import { companyBySlug } from "@/lib/db/companies";
import { hasDatabase } from "@/lib/db/mode";
import { floorDeviceOf } from "@/server/floor/raise";
import { floorReply, floorStatus, type FloorReplyResult, type FloorStatusResult } from "@/server/floor/status";
import { z } from "zod";
import { BAD_INPUT, badInput, parseInput } from "./input";
import { fail, type ActionFail } from "./result";

// The refusal of a wrong shape, with the optional message the floor results carry, so the status page reads both alike.
type BadFloorInput = ActionFail<typeof BAD_INPUT, { message?: string }>;

const StatusInput = z.tuple([z.string(), z.string()]);
const ReplyInput = z.tuple([z.string(), z.string(), z.string()]);

async function deviceKeyOf(slug: string): Promise<string | null> {
  if (!hasDatabase()) return null;
  const company = await companyBySlug(slug, { id: true });
  return company ? (await floorDeviceOf(slug, company.id, true)).key : null;
}

export async function floorStatusAction(slug: string, reference: string): Promise<FloorStatusResult | BadFloorInput> {
  if (!parseInput(StatusInput, [slug, reference])) return badInput();
  const key = await deviceKeyOf(slug);
  return key ? floorStatus(slug, reference, key) : fail("unknown");
}

export async function floorReplyAction(slug: string, reference: string, text: string): Promise<FloorReplyResult | BadFloorInput> {
  if (!parseInput(ReplyInput, [slug, reference, text])) return badInput();
  const key = await deviceKeyOf(slug);
  if (!key) return fail("unknown");
  const result = await floorReply(slug, reference, text, key);
  if (result.ok) revalidatePath("/" + slug, "layout");
  return result;
}
