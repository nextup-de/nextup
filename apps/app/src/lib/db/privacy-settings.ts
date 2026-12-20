// The company's privacy switches (GDP D17). No row means the defaults.
import { getDb } from "./client";

export type PrivacyPolicy = { reportScreenshots: boolean };

export async function loadPrivacyPolicy(companyId: string): Promise<PrivacyPolicy> {
  const row = await getDb().privacyPolicy.findUnique({ where: { companyId }, select: { reportScreenshots: true } });
  return { reportScreenshots: row?.reportScreenshots ?? true };
}
