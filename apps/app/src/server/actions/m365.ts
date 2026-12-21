"use server";
// "Connect Microsoft 365" (phase 2 of docs/plans/2026-10-22_sso-and-data-access.md): a person disconnects
// themselves. The console's switch and "disconnect everyone" are in console-connectors.ts. Connecting itself
// is the Microsoft flow in src/server/microsoft-login.ts (?as=connect).
import { redirect } from "next/navigation";
import { getViewerFor } from "@/features/auth/session";
import { companyPrefix } from "@/features/tenant/urls";
import { hasDatabase } from "@/lib/db/client";
import { deleteConnection } from "@/lib/db/connections";
import { z } from "zod";
import { parseInput, textForm } from "./input";

const DisconnectInput = z.tuple([textForm("slug")]);

/** The signed-in person removes their own connection. Only ever their own: the id comes from the session. */
export async function disconnectM365Action(form: FormData): Promise<void> {
  if (!parseInput(DisconnectInput, [form])) return;
  const slug = String(form.get("slug") ?? "");
  const viewer = slug ? await getViewerFor(slug) : null;
  if (!viewer || !hasDatabase()) return;
  if (await deleteConnection(viewer.companyId, viewer.userId)) console.info(`[m365] ${slug}: ${viewer.userId} disconnected Microsoft 365`);
  redirect(`${companyPrefix(slug)}/profile?m365=disconnected`);
}
