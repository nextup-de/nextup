// Sign-in and provisioning: Personal codes, Microsoft Entra ID, OIDC, SAML, SCIM and the audit log export.
// Company admins only (companyAdminOf). The page reads (load.ts); every change goes through server/actions/settings/sign-in.ts.
import { notFound } from "next/navigation";
import { SettingsHead } from "@/components/settings/SettingsParts";
import { SignInSettings } from "@/components/settings/SignInSettings";
import { SectionCard } from "@/components/ui/elements";
import { getT } from "@/i18n/server";
import { hasDatabase } from "@/lib/db/client";
import { companyById } from "@/lib/db/companies";
import { companyAdminOf } from "@/server/actions/settings/guard";
import { loadSignInView } from "./load";

export async function generateMetadata() {
  return { title: (await getT())("settingsSignIn.navLabel") };
}

type Props = { params: Promise<{ company: string }>; searchParams: Promise<{ tested?: string }> };

export default async function SignInSettingsPage({ params, searchParams }: Props) {
  const { company: slug } = await params;
  const { tested } = await searchParams;
  const t = await getT();
  if (!hasDatabase() || !process.env.AUTH_SECRET) return (
    <>
      <SettingsHead title={t("settingsSignIn.title")} />
      <SectionCard><p>{t("settingsSignIn.noDatabase")}</p></SectionCard>
    </>
  );
  const admin = await companyAdminOf(slug);
  if (!admin) notFound();
  const now = new Date();
  const co = await companyById(admin.companyId, { name: true, stage: true, entraTenantId: true });
  if (!co) notFound();
  const view = await loadSignInView({ ...co, id: admin.companyId, slug }, tested, now);

  return (
    <>
      <SettingsHead title={t("settingsSignIn.title")} lede={t("settingsSignIn.lead", { company: co.name })} />
      <SignInSettings view={view} />
    </>
  );
}
