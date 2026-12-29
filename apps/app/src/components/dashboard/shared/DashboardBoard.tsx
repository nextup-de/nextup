"use client";
// The manager's Dashboard: the wait ledger per unit and role against a baseline. Every number is
// DashboardData: from the log on the server, or - without a database - built here from the browser's own log
// with the same pure functions. Quiet (DESIGN_RULES §9): one row of controls, the tiles with value and change, and
// below one line each that opens - Trend, Answers, By unit and role, Load per desk. The baseline and where it comes
// from live in a tile's overlay. A section with nothing to say is not drawn; no person row, list or link.
// State in useDashboardBoard; the controls, the tile overlay and the two folds in their own files next to it.
import { useShell, useWorkspace } from "@/components/workspace/contexts";
import { BaselineDialog } from "@/components/dashboard/shared/BaselineDialog";
import { BreakdownCard } from "@/components/dashboard/shared/BreakdownCard";
import { PageSkeleton } from "@/components/dashboard/shared/PageSkeleton";
import { SavedOverlay } from "@/components/dashboard/shared/SavedOverlay";
import { SavedTile } from "@/components/dashboard/shared/SavedTile";
import { DeskLoadCard } from "@/components/overload/DeskLoadCard";
import { barHeights, shares, trendLabels, type TileView } from "@/features/metrics/dashboard";
import { breakdownCsv, csvFileName } from "@/features/metrics/csv";
import type { DashboardData } from "@/features/metrics/types";
import { useLocale, useT } from "@/i18n/client";
import { downloadCsv } from "@/lib/utils/download-csv";
import { shows } from "@/lib/utils/quiet";
import { exportDashboardCsvAction } from "@/server/actions/metrics";
import { AnswersFold } from "./AnswersFold";
import { BigValue } from "./BigValue";
import { BoardClose } from "./BoardClose";
import { BoardControls } from "./BoardControls";
import { ANSWERS, type Kind } from "./boardKeys";
import { TileOverlay } from "./TileOverlay";
import { TrendFold } from "./TrendFold";
import { useDashboardBoard } from "./useDashboardBoard";
import s from "./DashboardBoard.module.css";

/** A tile is its value and its change; what it is measured against opens with it. */
function Tile({ v, i, onOpen }: { v: TileView; i: number; onOpen: () => void }) {
  return (
    <button type="button" className={s.tile} data-accent={v.id} onClick={onOpen} data-testid={`dashboard-tile-${v.id}`} style={{ animationDelay: 40 + i * 50 + "ms" }}>
      <span className={s.tileLabel}><span className={s.tileDot} aria-hidden="true" />{v.label}</span>
      <BigValue text={v.value} />
      {v.delta && <span className={s.delta} data-tone={v.tone ?? undefined}>{v.delta}</span>}
    </button>
  );
}

/** Trend: months before the first case are left out, and stages without an open case. Neither: nothing. */
function Trend({ data, labels }: { data: DashboardData; labels: ReturnType<typeof trendLabels> }) {
  const first = data.trend.findIndex((m) => m.raised + m.answered + m.onTime > 0);
  const trend = first < 0 ? [] : data.trend.slice(first).map((m, j) => ({ ...m, at: first + j }));
  const stages = data.stages.filter((x) => x.open > 0);
  if (trend.length === 0 && stages.length === 0) return null;
  const trendMax = Math.max(1, ...trend.map((m) => Math.max(m.raised, m.answered, m.onTime)));
  return <TrendFold trend={trend} trendMax={trendMax} stages={stages} stageH={barHeights(stages.map((x) => x.open), 6)} labels={labels} />;
}

/** Answers, and the projects with a result. Neither: nothing. */
function Answers({ data }: { data: DashboardData }) {
  const { S, flag } = useWorkspace();
  const list = ANSWERS.map(([id, key]) => ({ id, key, n: data.answers[id] }));
  const total = list.reduce((a, x) => a + x.n, 0);
  const projects = flag("projects") ? S.projects.filter((p) => p.verdict !== null).slice(0, 8) : [];
  if (total === 0 && projects.length === 0) return null;
  return <AnswersFold answerList={list} answerTotal={total} answerPct={shares(list.map((x) => x.n))} projects={projects} />;
}

export function DashboardBoard({ data: fromServer, slug, kind: servedKind, unitId: servedUnit }: {
  data: DashboardData | null; slug: string | null; kind: Kind; unitId: string | null;
}) {
  const { tenant } = useWorkspace();
  const { showToast } = useShell();
  const t = useT();
  const locale = useLocale();
  const { served, data, tiles, kind, unitId, open, setOpen, menu, setMenu, view, setView, dialog, setDialog, go } = useDashboardBoard(fromServer, servedKind, servedUnit);
  if (!data) return <PageSkeleton kind="dashboard" delay />;

  const rows = view === "unit" ? data.units : data.roles;
  const exportCsv = async () => {
    let name: string;
    let body: string;
    if (served && slug) {
      const r = await exportDashboardCsvAction(slug, { kind, unitId }, view).catch(() => null);
      if (!r || !r.ok) { showToast(t("metrics.dashExportFailed")); return; }
      ({ name, body } = r.data);
    } else {
      name = csvFileName(view === "role" ? "roles" : "units", tenant.slug, data.fromDate, data.toDate);
      body = breakdownCsv(rows, locale, t);
    }
    downloadCsv(name, body);
    showToast(t("metrics.dashExported", { n: rows.length }));
  };

  const canBaseline = served !== null && slug !== null;
  const labels = trendLabels(data.trend, t);
  const nothing = data.scopeHidden || data.caseCount === 0;

  // ── tiles: only those with a number above 0 (lib/utils/quiet.ts); a 0 against a baseline that was not 0 is the result, so it stays ──
  const tileSays = (x: (typeof data.tiles)[number] | undefined) => !!x && (shows(x.value) || (x.value === 0 && shows(x.baseline)));
  const shownTiles = tiles.filter((v, i) => !v.hidden && tileSays(data.tiles[i]));

  const sel: TileView | undefined = open ? shownTiles.find((x) => x.id === open) : undefined;
  // "Saved per year" leads the tiles whenever a confirmed result saved a euro, also in a period without new cases.
  const savedOpen = open === "saved" && data.saved !== null;
  const lead = data.saved ? 1 : 0;
  const tileCount = (nothing ? 0 : shownTiles.length) + lead;

  return (
    <div className={s.root} data-testid="dashboard-board">
      {(sel || savedOpen || menu) && <div className={s.scrim} onClick={() => { setOpen(null); setMenu(null); }} aria-hidden="true" />}
      <div className={s.page}>
        <h1 className="nh-sr">{t("metrics.dashTitle")}</h1>
        <BoardControls data={data} kind={kind} unitId={unitId} menu={menu} setMenu={setMenu} go={go} canBaseline={canBaseline} onBaseline={() => setDialog(true)} onExport={() => void exportCsv()} />

        {data.scopeHidden && <p className={s.empty} data-testid="dashboard-scope-hidden">{t("metrics.dashScopeHidden")}</p>}
        {!data.scopeHidden && data.caseCount === 0 && <p className={s.empty}>{t("metrics.dashEmpty")}</p>}

        {tileCount > 0 && (
          <div className={s.tiles} data-count={tileCount}>
            {data.saved && <SavedTile saved={data.saved} onOpen={() => setOpen("saved")} delay={40} />}
            {!nothing && shownTiles.map((v, i) => <Tile key={v.id} v={v} i={i + lead} onOpen={() => setOpen(v.id)} />)}
          </div>
        )}

        {savedOpen && data.saved && <SavedOverlay saved={data.saved} onClose={() => setOpen(null)} close={<BoardClose onClose={() => setOpen(null)} />} />}

        {sel && <TileOverlay sel={sel} data={data} labels={labels} onClose={() => setOpen(null)} />}

        <div className={s.sections}>
          {!nothing && <>
            <Trend data={data} labels={labels} />
            <Answers data={data} />
            <BreakdownCard units={data.units} roles={data.roles} view={view} onView={setView} demoClock={data.demoClock} />
          </>}

          {/* The load of the desks: the rows the viewer may see - an admin every desk, the seat above its desk - drawn only while a desk is loaded. */}
          <DeskLoadCard />
        </div>
      </div>
      {dialog && slug && <BaselineDialog slug={slug} demoClock={data.demoClock} current={data.baseline} onClose={() => setDialog(false)} onSaved={() => { setDialog(false); showToast(t("metrics.blSaved")); }} />}
    </div>
  );
}
