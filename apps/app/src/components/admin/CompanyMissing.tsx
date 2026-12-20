// The console's page when its company is not in the database yet. Props in, JSX out.
import styles from "@/app/admin/admin.module.css";
import { getT } from "@/i18n/server";

/** A company stack whose database does not hold its COMPANY_SLUG yet - the seed has not run. */
export async function CompanyMissing() {
  const t = await getT();
  return (
    <section className={styles.card}>
      <h1>{t("adminConsole.missingTitle")}</h1>
      <p className="nh-hint">{t("adminConsole.missingText")}</p>
    </section>
  );
}
