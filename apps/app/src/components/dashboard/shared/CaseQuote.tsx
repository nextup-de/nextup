"use client";
// The case's own words on its page: the text, who raised it (and that they have left), their unit, the screenshots.
import { DeptChip, PersonFace } from "@/components/ui/elements";
import type { ReducedCase } from "@/features/cases/reducer";
import { isHandle } from "@/lib/utils/format";
import { useT } from "@/i18n/client";
import type { Shot } from "@/lib/shots";
import styles from "./CaseDetailView.module.css";

export function CaseQuote({ c, raiserInactive, attachments, shots, onOpenShot }: {
  c: ReducedCase; raiserInactive: boolean; attachments: number; shots: Shot[]; onOpenShot: (i: number) => void;
}) {
  const t = useT();
  return (
    <div className={styles.quote}>
      {c.body && <div className={styles.quoteText}>{c.body}</div>}
      <div className={styles.quoteBy}><PersonFace name={c.from} size="sm" /> {c.from}{raiserInactive && !isHandle(c.from) && <> <span className={styles.inactive} data-testid="raiser-inactive">({t("caseSee.inactive")})</span></>}{c.fromDept ? <> · <DeptChip name={c.fromDept} /></> : null}{attachments > 0 && <> · {t("dashboard.detailScreenshots", { count: attachments })}</>}</div>
      {shots.length > 0 && (
        <div className={styles.shots}>
          {shots.map((s, i) => (
            <button key={i} type="button" className={styles.shot} onClick={() => onOpenShot(i)} aria-label={t("dashboard.detailOpenShot", { name: s.name })}>
              {/* eslint-disable-next-line @next/next/no-img-element -- a local data URL, never fetched */}
              <img src={s.url} alt={s.name} />
            </button>
          ))}
        </div>
      )}
      {attachments > 0 && shots.length === 0 && <div className={styles.shotsGone}>{t("dashboard.detailShotsGone")}</div>}
    </div>
  );
}
