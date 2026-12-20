// Unlocks the admin area with ADMIN_ACCESS_CODE, or - on a company stack with Microsoft sign-in -
// with a Microsoft account that holds the NextUp.Admin app role. Not a user account: the admin area
// sits outside the role system.
import { redirect } from "next/navigation";
import { isAdmin } from "@/server/actions/admin";
import { AdminLoginForm } from "@/components/admin/AdminLoginForm";
import { AuthShell } from "@/components/auth/AuthShell";
import { AuthTitle } from "@/components/auth/AuthTitle";
import { isMicrosoftError, MICROSOFT_ERRORS } from "@/features/auth/entra";
import { getT } from "@/i18n/server";
import { companyForFlags } from "@/lib/db/flags";
import { demoFillAllowed } from "./demo-fill";
import { companyPrefix, singleCompany } from "@/features/tenant/urls";
import { microsoftAdminEnabled } from "@/server/microsoft-login";
import styles from "@/components/auth/forms.module.css";

/**
 * ADMIN_DEMO_FILL=true puts a "Demo code" button in the field so the code does not have to be
 * typed in front of a room. It sends ADMIN_ACCESS_CODE to the browser - only when the stack's
 * company is in stage demo, never on a box whose admin area is worth protecting (ITC D7).
 */
async function demoCode(slug: string | undefined): Promise<string | null> {
  if (process.env.ADMIN_DEMO_FILL !== "true" || !slug) return null;
  const stage = await companyForFlags(slug).then((c) => c?.stage).catch(() => undefined);
  return demoFillAllowed(stage) ? (process.env.ADMIN_ACCESS_CODE ?? null) : null;
}

export default async function AdminLoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await isAdmin()) redirect(process.env.TENANT_MODE === "subdomain" ? "/" : "/admin");
  const { error } = await searchParams;
  const t = await getT();
  const slug = process.env.COMPANY_SLUG?.trim();
  const microsoft = slug && (await microsoftAdminEnabled()) ? `${companyPrefix(slug)}/login/microsoft?as=admin` : null;
  return (
    <AuthShell embedded>
      <AuthTitle title={t("adminAccess.loginTitle")} sub={singleCompany() !== null ? t("adminAccess.loginScopeCompany") : t("adminAccess.loginScopeStack")} />
      {microsoft ? (
        <>
          {/* A plain link: the sign-in starts on a route handler that redirects to Microsoft. */}
          <a className="nh-btn nh-btn-primary nh-btn-block" href={microsoft}>{t("auth.continueWithMicrosoft")}</a>
          <p className="nh-hint">{t("adminAccess.loginMicrosoftOr")}</p>
        </>
      ) : null}
      {isMicrosoftError(error) ? <p className={styles.error} role="alert">{MICROSOFT_ERRORS[error]}</p> : null}
      <AdminLoginForm demoCode={await demoCode(slug)} />
    </AuthShell>
  );
}
