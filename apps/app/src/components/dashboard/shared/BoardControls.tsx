"use client";
// The Dashboard's one row of controls: the unit, the period (and the baseline behind it), Export CSV.
import { useT } from "@/i18n/client";
import type { DashboardData } from "@/features/metrics/types";
import type { Kind, Menu } from "./boardKeys";
import s from "./DashboardBoard.module.css";

export function BoardControls({ data, kind, unitId, menu, setMenu, go, canBaseline, onBaseline, onExport }: {
  data: DashboardData; kind: Kind; unitId: string | null; menu: Menu; setMenu: (m: Menu) => void; go: (kind: Kind, unit: string | null) => void;
  canBaseline: boolean; onBaseline: () => void; onExport: () => void;
}) {
  const t = useT();
  const unitLabel = unitId ? data.units.find((u) => u.id === unitId)?.label ?? t("metrics.dashUnitAll") : t("metrics.dashUnitAll");
  const periodLabel = t(kind === "30d" ? "metrics.dashPeriod30d" : kind === "quarter" ? "metrics.dashPeriodQuarter" : "metrics.dashPeriodGolive");
  return (
    <div className={s.controls}>
      <div className={s.menuWrap}>
        <button type="button" className={s.pill} aria-haspopup="menu" aria-expanded={menu === "unit"} aria-label={t("metrics.dashUnitLabel")} onClick={() => setMenu(menu === "unit" ? null : "unit")} data-testid="dashboard-unit-menu">{unitLabel} ▾</button>
        {menu === "unit" && (
          <div className={s.menu} role="menu">
            <button type="button" role="menuitemradio" aria-checked={unitId === null} className={s.menuItem} onClick={() => go(kind, null)}>{t("metrics.dashUnitAll")}</button>
            {data.units.map((u) => (
              <button key={u.id} type="button" role="menuitemradio" aria-checked={unitId === u.id} className={s.menuItem} style={{ paddingLeft: `calc(var(--nh-sp-12) + ${u.depth} * var(--nh-sp-14))` }} onClick={() => go(kind, u.id)}>{u.label}</button>
            ))}
          </div>
        )}
      </div>
      <div className={s.menuWrap}>
        <button type="button" className={s.pill} aria-haspopup="menu" aria-expanded={menu === "period"} aria-label={t("metrics.dashPeriodLabel")} onClick={() => setMenu(menu === "period" ? null : "period")} data-testid="dashboard-period-menu">{periodLabel} ▾</button>
        {menu === "period" && (
          <div className={s.menu} role="menu">
            <button type="button" role="menuitemradio" aria-checked={kind === "30d"} className={s.menuItem} onClick={() => go("30d", unitId)}>{t("metrics.dashPeriod30d")}</button>
            <button type="button" role="menuitemradio" aria-checked={kind === "quarter"} className={s.menuItem} onClick={() => go("quarter", unitId)}>{t("metrics.dashPeriodQuarter")}</button>
            <button type="button" role="menuitemradio" aria-checked={kind === "golive"} className={s.menuItem} disabled={!data.baseline} title={data.baseline ? undefined : t("metrics.dashPeriodGoliveNeeds")} onClick={() => go("golive", unitId)}>{t("metrics.dashPeriodGolive")}</button>
            {canBaseline && <button type="button" role="menuitem" className={s.menuItem} onClick={() => { setMenu(null); onBaseline(); }} data-testid="dashboard-baseline-open">{t("metrics.dashPeriodBaseline")}</button>}
          </div>
        )}
      </div>
      <button type="button" className={s.pillQuiet} onClick={onExport} data-testid="dashboard-export">{t("metrics.dashExport")}</button>
    </div>
  );
}
