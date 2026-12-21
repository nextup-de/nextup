"use client";
// Go-live card: every stage move, with when and by whom.
import { SectionCard } from "@/components/ui/elements";
import { useFormat, useT } from "@/i18n/client";
import type { GoLiveHistoryRow } from "./GoLive";
import s from "./settings.module.css";
import styles from "./GoLive.module.css";

export function GoLiveHistory({ history, stageName }: { history: GoLiveHistoryRow[]; stageName: (x: string) => string }) {
  const t = useT();
  const f = useFormat();
  return (
    <SectionCard name="history" title={t("settingsGoLive.historyTitle")}>
      {history.length === 0 ? (
        <p className={s.empty}>{t("settingsGoLive.historyEmpty")}</p>
      ) : (
        <ul className={styles.history} data-testid="settings-golive-history">
          {history.map((h) => (
            <li key={h.id}>
              <span className={styles.when}>{f.date(h.at, "day")}</span>
              <span>{h.from ? t("settingsGoLive.historyMove", { from: stageName(h.from), to: stageName(h.to) }) : t("settingsGoLive.historyCreated", { stage: stageName(h.to) })}</span>
              <span className={styles.by}>{h.byName ?? t("settingsGoLive.historyNextUp")}</span>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}
