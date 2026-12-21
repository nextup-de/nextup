// The Weekly email card of /settings/pilot-report (PIL D12): the company's active managers, who of them gets the
// mail, and the address of the person looking (for "send it to me"). Every read names the company.
import { getDb } from "./client";

export type PilotMailCard = { managers: { id: string; name: string }[]; chosen: string[]; email: string };

export async function pilotMailCard(companyId: string, userId: string): Promise<PilotMailCard> {
  const db = getDb();
  const [managers, prefs, me] = await Promise.all([
    db.user.findMany({ where: { companyId, role: "manager", active: true }, select: { id: true, name: true }, orderBy: [{ name: "asc" }, { id: "asc" }] }),
    db.notifyPreference.findMany({ where: { companyId, template: "pilot.report", on: true }, select: { userId: true } }),
    db.user.findFirst({ where: { id: userId, companyId }, select: { email: true } }),
  ]);
  return { managers, chosen: prefs.map((p) => p.userId), email: me?.email ?? "" };
}
