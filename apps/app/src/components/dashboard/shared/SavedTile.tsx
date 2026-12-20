"use client";
// "Saved per year" on the Dashboard: the tile with the sum in euros; a click opens the calculation behind it
// (SavedOverlay.tsx).
import type { Saved } from "@/features/metrics/types";
import { useFormat, useT } from "@/i18n/client";
import s from "./DashboardBoard.module.css";

export function SavedTile({ saved, onOpen, delay }: { saved: Saved; onOpen: () => void; delay: number }) {
  const t = useT();
  const fmt = useFormat();
  return (
    <button type="button" className={s.tile} data-accent="saved" onClick={onOpen} data-testid="dashboard-tile-saved" style={{ animationDelay: delay + "ms" }}>
      <span className={s.tileLabel}><span className={s.tileDot} aria-hidden="true" />{t("metrics.savedTitle")}</span>
      <span className={s.tileValue}>{fmt.euro(saved.eur)}</span>
    </button>
  );
}
