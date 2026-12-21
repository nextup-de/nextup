"use server";
// The viewer's notices in the app (plan INB, D5): marking them read. Only ever the signed-in viewer's own: the user id
// and the company come from the session, never from the arguments.
import { getViewerFor } from "@/features/auth/session";
import { hasDatabase } from "@/lib/db/client";
import { markNoticesRead } from "@/lib/db/notices";
import { z } from "zod";
import { badInput, parseInput } from "./input";
import { type ActionResult, fail, ok } from "./result";

export type MarkNoticesResult = ActionResult<{ changed: number }, string>;

const MarkInput = z.tuple([z.string(), z.array(z.string()).optional()]);

/** Mark the viewer's notices read: the given ids, or every unread one. Another person's ids change nothing. */
export async function markNoticesReadAction(slug: string, ids?: string[]): Promise<MarkNoticesResult> {
  if (!parseInput(MarkInput, [slug, ids])) return badInput();
  const viewer = hasDatabase() ? await getViewerFor(slug) : null;
  if (!viewer) return fail("not signed in");
  if (ids !== undefined && (!Array.isArray(ids) || ids.some((id) => typeof id !== "string"))) return fail("bad ids");
  return ok({ changed: await markNoticesRead(viewer.companyId, viewer.userId, ids) });
}
