"use client";
// Four facts of a case under its text: the desk, the route, what waiting costs, the outcome.
import type { ReducedCase } from "@/features/cases/reducer";
import { useT } from "@/i18n/client";
import styles from "./CaseDetailView.module.css";

export function CaseTiles({ c }: { c: ReducedCase }) {
  const t = useT();
  return (
    <div className={styles.tiles}>
      <div className={styles.tile}><div className={styles.tileTitle}>{c.assignee}</div><div className={styles.tileL}>{t("dashboard.detailOnDesk")}{c.escalated ? " " + t("dashboard.detailAlso", { to: c.escalated.to }) : ""}</div></div>
      <div className={styles.tile}><div className={styles.tileTitle}>{c.route ? c.route.type : t("dashboard.detailNoRoute")}</div><div className={styles.tileL}>{c.route ? t("dashboard.detailDeputyBuddy", { deputy: c.route.deputy, buddy: c.route.buddy }) : t("dashboard.detailTriage")}</div></div>
      <div className={styles.tile}><div className={styles.tileTitle}>{c.upside || t("dashboard.detailNotEstimated")}</div><div className={styles.tileL}>{t("dashboard.detailCostWaiting")}</div></div>
      <div className={styles.tile}><div className={styles.tileTitle}>{c.shipped ? c.shipped.outcome : c.building?.expected ? t("dashboard.detailExpected", { x: c.building.expected }) : t("dashboard.detailPending")}</div><div className={styles.tileL}>{t("dashboard.detailOutcome")}</div></div>
    </div>
  );
}
