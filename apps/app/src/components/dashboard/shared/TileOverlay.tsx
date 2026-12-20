"use client";
// A Dashboard tile opened: its value and what it is measured against, month by month and by unit.
import { DeptChip } from "@/components/ui/elements";
import { barHeights, type TileView } from "@/features/metrics/dashboard";
import type { DashboardData } from "@/features/metrics/types";
import { useT } from "@/i18n/client";
import { shows } from "@/lib/utils/quiet";
import { BoardClose } from "./BoardClose";
import s from "./DashboardBoard.module.css";

export function TileOverlay({ sel, data, labels, onClose }: { sel: TileView; data: DashboardData; labels: string[]; onClose: () => void }) {
  const t = useT();
  // The overlay's one line under the note: what the value is out of, then the baseline (only when there is one).
  const facts = (v: TileView) => [v.aiOffLine ? "" : v.sub, data.baseline ? v.baselineLine : ""].filter(Boolean).join(" · ");
  return (
    <div className={s.overlay} role="dialog" aria-label={sel.label} data-testid="dashboard-detail" data-accent={sel.id}>
      <div className={s.overlayHead}>
        <div className={s.titleCol}>
          <h3 className={s.overlayTitle}><span className={s.overlayValue}>{sel.value}</span> <span className={s.muted}>{sel.label}</span></h3>
          <span className={s.note}>{sel.note}</span>
          {facts(sel) && <span className={s.note} data-testid="dashboard-baseline">{facts(sel)}</span>}
          {sel.aiOffLine && <span className={s.note}>{sel.aiOffLine}</span>}
          {sel.provenance && <span className={s.note} data-testid="dashboard-provenance">{sel.provenance}</span>}
        </div>
        <BoardClose onClose={onClose} />
      </div>
      <div className={s.overlayGrid}>
        <div className={s.panel}>
          <span className={s.panelTitle}>{t("metrics.overlayMonthByMonth")}</span>
          <div className={s.months}>
            {(() => {
              const mh = barHeights(sel.months, 4);
              const off = data.trend.length - sel.months.length;
              return sel.months.map((m, j) => (
                <div key={j} className={s.month}>
                  <span className={s.monthVal}>{shows(m) ? m : null}</span>
                  <span className={s.monthBar} data-base={data.trend[off + j]?.baseline ? "true" : undefined} style={{ height: mh[j] + "%" }} />
                  <span className={s.note}>{labels[off + j]}</span>
                </div>
              ));
            })()}
          </div>
        </div>
        {sel.split && sel.split.some((r) => r.value !== null) && (
          <div className={s.panel}>
            <span className={s.panelTitle}>{t("metrics.overlayByUnit")}</span>
            {sel.split.filter((r) => r.value !== null).map((r) => (
              <div key={r.id} className={s.splitRow}>
                <span className={s.rowName} style={{ paddingLeft: r.depth * 14 }}><DeptChip name={r.label} /></span>
                <span className={s.track}><span className={s.fill} style={{ width: r.share + "%" }} /></span>
                <span className={s.num}>{r.value}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
