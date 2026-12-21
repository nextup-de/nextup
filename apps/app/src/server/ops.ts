// The stack's outbound link to admin.sellux.ch (nextup-admin): who it is and how it calls.
//
//   OPS_URL    https://admin.sellux.ch        unset = nothing leaves this stack
//   OPS_TOKEN  this stack's token, issued in admin.sellux.ch -> Stacks
//
// Shared by the once-a-minute jobs: tickets, health, errors, flags, platform jobs, demo logins.
// Not a "use server" module.
import { hasDatabase } from "@/lib/db/client";

export type Ops = { url: string; token: string; secret: string };

/** OPS_URL + OPS_TOKEN, or null: then nothing leaves this stack. */
export function opsConfig(): Ops | null {
  const url = process.env.OPS_URL?.replace(/\/+$/, "");
  const token = process.env.OPS_TOKEN;
  const secret = process.env.AUTH_SECRET;
  if (!url || !token || !secret || !hasDatabase()) return null;
  return { url, token, secret };
}

export async function call(ops: Ops, path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(ops.url + path, {
    ...init,
    headers: { ...init.headers, authorization: `Bearer ${ops.token}`, "content-type": "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
}
