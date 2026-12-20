"use client";
// Every desk a case has been on, in order; the last one is where it is now.
import { PersonFace } from "@/components/ui/elements";
import { useT } from "@/i18n/client";
import styles from "./CaseDetailView.module.css";

export function CaseDesks({ chain, escalated }: { chain: string[]; escalated: boolean }) {
  const t = useT();
  return (
    <div className={styles.desks}>
      <span className={styles.label}>{t("dashboard.detailDesks")}</span>
      <span className={styles.chain}>
        {chain.map((name, i) => (
          <span key={i} className={styles.hop} data-last={i === chain.length - 1 ? "true" : undefined}>
            {i > 0 && <span className={styles.arrow} aria-hidden="true">→</span>}
            <PersonFace name={name} size="sm" />{name}
          </span>
        ))}
        {escalated && <span className={styles.auto}>{t("dashboard.detailAutoEscalated")}</span>}
      </span>
    </div>
  );
}
