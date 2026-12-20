"use client";
// The Dashboard's Trend line, opened: raised, answered and on time per month, and how many wait at each stage.
import { Fold } from "@/components/ui/elements";
import type { DashboardData } from "@/features/metrics/types";
import { useT } from "@/i18n/client";
import { SERIES, STATUS_KEY } from "./boardKeys";
import s from "./DashboardBoard.module.css";

type Month = DashboardData["trend"][number] & { at: number };

export function TrendFold({ trend, trendMax, stages, stageH, labels }: {
  trend: Month[]; trendMax: number; stages: DashboardData["stages"]; stageH: number[]; labels: string[];
}) {
  const t = useT();
  return (
    <Fold name="trend" summary={t("metrics.foldTrend")}>
      <div className={s.pair}>
        {trend.length > 0 && (
          <section className={s.chart} data-testid="dashboard-trend">
            <h3 className={s.chartTitle}>{t("metrics.trendTitle")}</h3>
            <div className={s.legendRow}>
              {SERIES.map(([k, key]) => <span key={k} className={s.legendItem}><span className={s.swatch} data-series={k} />{t(key)}</span>)}
            </div>
            <div className={s.groups} role="table" aria-label={t("metrics.trendTable")}>
              {trend.map((m) => (
                <div key={m.at} className={s.group} role="row" data-base={m.baseline ? "true" : undefined}>
                  <div className={s.groupBars}>
                    {SERIES.map(([k, key]) => (
                      <span key={k} className={s.gBar} data-series={k} role="cell" aria-label={`${t(key)}: ${m[k]}`} title={`${t(key)}: ${m[k]}`} style={{ height: Math.max(2, (m[k] / trendMax) * 100) + "%" }}>
                        {k === "raised" && m.raised > 0 && <span className={s.gVal}>{m.raised}</span>}
                      </span>
                    ))}
                  </div>
                  <span className={s.step} role="rowheader">{labels[m.at]}</span>
                </div>
              ))}
            </div>
          </section>
        )}
        {stages.length > 0 && (
          <section className={s.chart} data-testid="dashboard-stages">
            <h3 className={s.chartTitle}>{t("metrics.stageTitle")}</h3>
            <div className={s.stageBars}>
              {stages.map((x, i) => {
                const key = STATUS_KEY[x.status as keyof typeof STATUS_KEY];
                // The average wait shows on hover; a stage that is being built has none.
                const avg = x.status !== "building" && x.avgDays !== null ? t("metrics.stageAvg", { n: x.avgDays }) : undefined;
                return (
                  <div key={x.status} className={s.stage} data-status={x.status} title={avg}>
                    <span className={s.stageN}>{x.open}</span>
                    <span className={s.stageTrack}><span className={s.stageBar} style={{ height: stageH[i] + "%", animationDelay: 80 + i * 60 + "ms" }} /></span>
                    <span className={s.stageName}><span className={s.stageDot} aria-hidden="true" />{key ? t(key) : x.status}</span>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </Fold>
  );
}
