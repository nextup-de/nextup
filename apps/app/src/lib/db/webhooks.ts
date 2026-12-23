// A company's webhook subscriptions (docs/adr/0004-webhook-and-outbox.md). The secrets are sealed with the
// vault (features/connectors/vault.ts) bound to "webhook:<companyId>" and come out only through
// subscriptionsOf(), for the delivery that signs with them.
import { getDb } from "@/lib/db/client";
import { open, vaultKey } from "@/features/connectors/vault";

export const webhookContext = (companyId: string) => `webhook:${companyId}`;

export type Subscription = {
  id: string;
  url: string;
  secrets: string[];
  events: string[];
  on: boolean;
  updatedBy: string | null;
};

/** Rows whose secret did not open, already logged: once per row, not once per round. */
const warned = new Set<string>();

/** The company's subscriptions with their secrets opened. A secret that does not open is dropped and logged once. */
export async function subscriptionsOf(companyId: string): Promise<Subscription[]> {
  // small table: a company's webhook subscriptions
  const rows = await getDb().webhookSubscription.findMany({ where: { companyId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
  const key = vaultKey();
  return rows.map((r) => {
    const secrets: string[] = [];
    for (const sealed of r.secrets) {
      const plain = key ? open(sealed, key, webhookContext(companyId)) : null;
      if (plain !== null) secrets.push(plain);
      else if (!warned.has(r.id)) {
        warned.add(r.id);
        console.warn(`webhook subscription ${r.id}: a secret does not open and is dropped`);
      }
    }
    return { id: r.id, url: r.url, secrets, events: r.events, on: r.on, updatedBy: r.updatedBy };
  });
}

export type SubscriptionSummary = {
  id: string;
  url: string;
  events: string[];
  on: boolean;
  secretCount: number;
  updatedBy: string | null;
  updatedAt: Date;
};

/** The company's subscriptions for the settings page: no secrets, only how many each has. */
export async function listSubscriptions(companyId: string): Promise<SubscriptionSummary[]> {
  // small table: a company's webhook subscriptions
  const rows = await getDb().webhookSubscription.findMany({ where: { companyId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
  return rows.map((r) => ({ id: r.id, url: r.url, events: r.events, on: r.on, secretCount: r.secrets.length, updatedBy: r.updatedBy, updatedAt: r.updatedAt }));
}
