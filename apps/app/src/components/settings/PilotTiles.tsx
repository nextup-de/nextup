"use client";
// The pilot report's four tiles for the selected week: the value, a note, the baseline and the written delta.
import type { PilotMetric, PilotMetricKey } from "@/features/metrics/types";
import { useFormat, useT } from "@/i18n/client";
import type { SelectedWeek } from "./PilotReport";
import { pilotKey as key, TILE_LABEL, TILES } from "./pilotLabels";
import styles from "./PilotReport.module.css";

type Props = { sel: SelectedWeek; promiseDays: number; hasBaseline: boolean };

export function PilotTiles({ sel, promiseDays, hasBaseline }: Props) {
  const t = useT();
  const f = useFormat();
  const metric = (k: PilotMetricKey): PilotMetric | undefined => sel.metrics.find((m) => m.key === k);

  /** The written delta against the baseline; null without both numbers. */
  const delta = (k: PilotMetricKey, m: PilotMetric): string | null => {
    if (m.value === null || m.baseline === null) return null;
    const d = Math.round((m.value - m.baseline) * 10) / 10;
    if (d === 0) return t(key("deltaSame"));
    const n = f.number(Math.abs(d));
    if (k === "casesPer10") return t(key(d > 0 ? "deltaMore" : "deltaFewer"), { n });
    if (k === "firstReasonedAnswer") return t(key(d < 0 ? "deltaFaster" : "deltaSlower"), { n });
    return t(key(d > 0 ? "deltaPointsMore" : "deltaPointsFewer"), { n });
  };
  const tileValue = (k: PilotMetricKey, m: PilotMetric): string => {
    if (m.hidden) return t(key("tooFewToShow"));
    if (m.value === null) return "–";
    if (k === "firstReasonedAnswer") return t(key("unitWorkingDays"), { n: f.number(m.value) });
    return k === "casesPer10" ? f.number(m.value) : `${f.number(m.value)} %`;
  };
  const baselineText = (k: PilotMetricKey, m: PilotMetric): string => {
    if (!hasBaseline || m.baseline === null) return t(key("baselineNone"));
    return t(key("baseline"), { n: k === "casesPer10" || k === "firstReasonedAnswer" ? f.number(m.baseline) : `${f.number(m.baseline)} %` });
  };

  return (
    <div className={styles.tiles} data-testid="pilot-tiles">
      {TILES.map((k) => {
        const m = metric(k);
        if (!m) return null;
        const note = k === "firstReasonedAnswer" ? t(key("tileFirstAnswerNote")) : k === "withinPromisePct" ? t(key("tileOnTimeNote"), { days: promiseDays }) : null;
        const d = delta(k, m);
        return (
          <section key={k} className={styles.tile} data-tile={k}>
            <h2 className={styles.tileLabel}>{t(key(TILE_LABEL[k]))}</h2>
            <p className={styles.tileValue}>{tileValue(k, m)}</p>
            {note ? <p className={styles.tileSub}>{note}</p> : null}
            <p className={styles.tileSub}>{baselineText(k, m)}</p>
            {d ? <p className={styles.tileSub}>{d}</p> : null}
          </section>
        );
      })}
    </div>
  );
}
