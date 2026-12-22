// Go-live: the stage, the checklist and the switch. Company admins only; the checks run on load.
import { notFound } from "next/navigation";
import { GoLive, type GoLiveHistoryRow } from "@/components/settings/GoLive";
import { SETTINGS_SECTIONS } from "@/features/settings/sections";
import type { Agreements } from "@/features/pilot/agreements";
import { goLiveChecks, type GoLiveCheck } from "@/features/pilot/go-live";
import { companyPrefix } from "@/features/tenant/urls";
import { getT } from "@/i18n/server";
import { hasDatabase } from "@/lib/db/client";
import { companyById, companyConfigOf } from "@/lib/db/companies";
import { userNames } from "@/lib/db/users";
import { loadAgreements } from "@/server/settings/agreements";
import { loadGoLiveInput, stageMoves } from "@/server/read-models/go-live";
import { companyAdminOf } from "@/server/actions/settings/guard";
import { readBackupStatus } from "@/server/backup-status";
import { mailStatus } from "@/server/mail";

export async function generateMetadata() {
  return { title: (await getT())("settingsGoLive.navLabel") };
}

export default async function GoLivePage({ params }: { params: Promise<{ company: string }> }) {
  const { company } = await params;
  const t = await getT();
  if (!hasDatabase() || !process.env.AUTH_SECRET) return <h1>{t("settingsGoLive.title")}</h1>;
  const admin = await companyAdminOf(company);
  if (!admin) notFound();
  const now = new Date();
  const row = await companyById(admin.companyId, { name: true, stage: true, createdAt: true });
  if (!row) notFound();

  let checks: GoLiveCheck[] | null = null;
  let agreements: Agreements = {};
  let aiOn = false;
  if (row.stage !== "demo") {
    try {
      const input = await loadGoLiveInput(admin.companyId, now, { mailStatus, readBackupStatus });
      checks = goLiveChecks(input);
      agreements = input.agreements;
      aiOn = input.ai.choice !== "off"; // as the agreements check counts it
    } catch {
      checks = null; // the page says so and offers Check again
      agreements = await loadAgreements(admin.companyId).catch(() => ({}));
    }
  }
  const [moves, config] = await Promise.all([
    stageMoves(admin.companyId),
    companyConfigOf(admin.companyId, { notifications: true }),
  ]);
  const names = await userNames(admin.companyId, moves.map((m) => m.actorUserId));
  const history: GoLiveHistoryRow[] = moves.map((m, n) => ({
    id: `${m.at.toISOString()}-${n}`, at: m.at.toISOString(), from: m.from, to: m.to,
    byName: m.actorUserId ? names.get(m.actorUserId) ?? null : null,
  }));
  const links = Object.fromEntries(SETTINGS_SECTIONS.map((s) => [s.key, { href: `${companyPrefix(company)}/settings/${s.path}`, label: t(s.label) }]));

  return (
    <GoLive
      slug={company}
      company={row.name}
      stage={row.stage}
      since={(moves[0]?.at ?? row.createdAt).toISOString()}
      checks={checks}
      checkedAt={now.toISOString()}
      notifications={config?.notifications ?? false}
      links={links}
      history={history}
      agreements={agreements}
      aiOn={aiOn}
    />
  );
}
