// Rows a database test needs before it starts. In the app they are written by the settings actions (floor-devices.ts,
// webhooks.ts), with their checks and audit rows; those are tested in tests/db/floor-devices.test.ts and api-webhooks-page.test.ts.
import { seal, vaultKey } from "@/features/connectors/vault";
import { getDb } from "@/lib/db/client";
import { hashFloor } from "@/lib/db/floor";
import { webhookContext } from "@/lib/db/webhooks";

/** A person's floor code, stored as its hash. */
export async function addFloorCode(companyId: string, userId: string, code: string): Promise<void> {
  await getDb().floorCode.create({ data: { companyId, userId, codeHash: hashFloor(companyId, code) } });
}

/** A switched-on webhook subscription to `case.raised` with sealed secrets. Returns its id. */
export async function addSubscription(companyId: string, url: string, secrets: string[], updatedBy: string | null = null): Promise<string> {
  const key = vaultKey();
  if (!key) throw new Error("CONNECTOR_VAULT_KEY is not set");
  const row = await getDb().webhookSubscription.create({
    data: { companyId, url, secrets: secrets.map((s) => seal(s, key, webhookContext(companyId))), events: ["case.raised"], on: true, updatedBy },
    select: { id: true },
  });
  return row.id;
}
