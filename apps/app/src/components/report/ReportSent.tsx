"use client";
import Link from "next/link";
import { useT } from "@/i18n/client";
import styles from "./ReportButton.module.css";

/** After Send: the report's label, and where the person follows their reports. */
export function ReportSent({ sent, reportsHref, close }: { sent: string; reportsHref: string | null; close: () => void }) {
  const t = useT();
  return (
    <div>
      <div className={styles.eyebrow}>{t("report.sent")}</div>
      <h2 id="report-title" className={styles.title}>{t("report.thanks", { label: sent })}</h2>
      <p className={styles.sub}>
        {t("report.sentSees")}
        {reportsHref ? (
          <>
            {t("report.sentFollow")}{" "}
            <Link href={reportsHref} onClick={close}>{t("report.myReports")}</Link>
          </>
        ) : null}
        .
      </p>
      <div className={styles.actions}>
        <button type="button" className="nh-btn nh-btn-primary" onClick={close}>{t("common.close")}</button>
      </div>
    </div>
  );
}
