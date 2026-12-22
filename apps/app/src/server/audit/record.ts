// The audit trail as server code uses it: the writer and its actors (lib/db/audit-write.ts, where lib/db can
// reach them too), and the one actor that needs the session, the signed-in /admin console.
import type { AuditActor } from "@/lib/db/audit-write";
import { consoleCompany } from "@/server/console-guard";

export { DIRECTORY_ACTOR, PLATFORM_ACTOR, SYSTEM_ACTOR, recordAudit, settingsActor, tokenActor, type AuditActor, type AuditEntry } from "@/lib/db/audit-write";

/**
 * The actor of the signed-in /admin session. Entra and stack-admin sessions are the console; the shared
 * code and support are their own kinds. The /admin cookie names a person by sign-in name, not by user id,
 * so there is no user id to record. Without a console session this refuses: a write that nobody is
 * entitled to make must not pass as the platform's.
 */
export async function consoleActor(): Promise<AuditActor> {
  const c = await consoleCompany();
  if (!c) throw new Error("audit: no console session, no actor");
  if (c.via === "break-glass") return { kind: "break-glass", userId: null };
  if (c.via === "support") return { kind: "support", userId: null };
  return { kind: "console", userId: null };
}
