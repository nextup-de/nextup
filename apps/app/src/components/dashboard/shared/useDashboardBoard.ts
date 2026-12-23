"use client";
// The Dashboard's own state (DashboardBoard): which overlay or menu is open, unit or role, the baseline dialog,
// and the period and unit - in the address when the numbers come from the server, else here; the numbers
// themselves, built here from the browser's own log when there is no server copy.
import { useRouter, usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useWorkspace } from "@/components/workspace/contexts";
import { dashboardFromInput, tileViews } from "@/features/metrics/dashboard";
import { ledgerInputFromState } from "@/features/metrics/from-state";
import type { DashboardData, TileId } from "@/features/metrics/types";
import { useT } from "@/i18n/client";
import type { Kind, Menu } from "./boardKeys";

export function useDashboardBoard(fromServer: DashboardData | null, servedKind: Kind, servedUnit: string | null) {
  const { S, log, seed, ready, sampleData } = useWorkspace();
  // The sample data exists only in this browser, so its numbers are built here too.
  const served = sampleData ? null : fromServer;
  const t = useT();
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState<TileId | "saved" | null>(null);
  const [menu, setMenu] = useState<Menu>(null);
  const [view, setView] = useState<"unit" | "role">("unit");
  const [dialog, setDialog] = useState(false);
  const [localKind, setLocalKind] = useState<Kind>(servedKind);
  const [localUnit, setLocalUnit] = useState<string | null>(servedUnit);

  const kind = served ? servedKind : localKind;
  const unitId = served ? servedUnit : localUnit;

  const data = useMemo<DashboardData | null>(() => {
    if (served) return served;
    if (!ready) return null;
    return dashboardFromInput(ledgerInputFromState(S, log, seed, S.day, true), localKind, localUnit, null, false);
  }, [served, ready, S, log, seed, localKind, localUnit]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(null); setMenu(null); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const tiles = useMemo(() => (data ? tileViews(data, t) : []), [data, t]);

  const go = (nextKind: Kind, nextUnit: string | null) => {
    setMenu(null);
    if (!served) { setLocalKind(nextKind); setLocalUnit(nextUnit); return; }
    const q = new URLSearchParams();
    if (nextKind !== "30d") q.set("period", nextKind);
    if (nextUnit) q.set("unit", nextUnit);
    const qs = q.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname);
  };

  return { served, data, tiles, kind, unitId, open, setOpen, menu, setMenu, view, setView, dialog, setDialog, go };
}
