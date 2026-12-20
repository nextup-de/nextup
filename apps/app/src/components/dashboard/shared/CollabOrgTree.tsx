"use client";
// The org chart of the collaboration page on its pan + zoom canvas: who reports to whom, the people
// of the pick lit up, a marker where it waits, folds, and the zoom buttons.
import { avatarTone } from "@/lib/avatar";
import { useT } from "@/i18n/client";
import { ini } from "@/lib/utils/format";
import styles from "./CollaborationView.module.css";
import { ACCENT, INK, curve, orth } from "./collaboration";
import type { CollabModel } from "./collabModel";
import type { CollabState } from "./useCollaboration";

export function CollabOrgTree({ m, s }: { m: CollabModel; s: CollabState }) {
  const t = useT();
  const { st, sp, tree, pos, chain, chainLook, treeLines, litNames, stuckAt, shown, hasReports, pickPerson, toggleFold, fitAll, fitSelection } = m;
  const { treeMode, collapsed, setCollapsed } = s;
  const { attach: canvasAttach, view: cv, dragging, zoomBy, handlers: canvasHandlers } = s.canvas;
  return (
    <div className={styles.treeWrap} ref={canvasAttach} data-dragging={dragging ? "true" : undefined} {...canvasHandlers}>
      <svg className={styles.tree} role="img" aria-label={t("dashboard.collabOrgChart")}>
        <g className={styles.canvas} transform={"translate(" + cv.x + " " + cv.y + ") scale(" + cv.k + ")"}>
          {tree.edges.map((e) => { const a = pos.get(e.from)!, b = pos.get(e.to)!, on = chain.has(e.from + ">" + e.to); return <path key={e.from + e.to} d={orth(a, b)} fill="none" stroke={on ? chainLook.stroke : "var(--nh-line-2)"} strokeWidth={on ? 2.6 : 1.2} strokeDasharray={on ? chainLook.dash : undefined} strokeLinecap="round" />; })}
          {treeMode === "lines" && treeLines.map((l) => { const a = pos.get(l.a), b = pos.get(l.b); return a && b ? <path key={l.a + l.b} d={curve(a, b)} fill="none" stroke={l.stroke} strokeWidth={1.8} strokeDasharray={l.dash} strokeLinecap="round" opacity={0.9} /> : null; })}
          {tree.nodes.map((n) => {
            const p = pos.get(n.person.name)!;
            const lit = litNames.has(n.person.name), me = sp?.name === n.person.name, tag = stuckAt.get(n.person.name);
            const dim = (st || sp) && !lit;
            const hidden = shown.folded.get(n.person.name) ?? 0;
            return (
              <g key={n.person.name} className={styles.node} opacity={dim ? 0.38 : 1} onClick={() => pickPerson(n.person.name)} data-avatar={avatarTone(n.person.name)}>
                {tag && <circle cx={p.x} cy={p.y} r={21} fill="none" stroke={ACCENT} strokeWidth={2.2} />}
                <circle cx={p.x} cy={p.y} r={15} className={styles.dot} data-lit={lit ? "true" : undefined} data-me={me ? "true" : undefined} />
                <text x={p.x} y={p.y} dy={4} textAnchor="middle" className={styles.nodeIni}>{ini(n.person.name)}</text>
                <text x={p.x} y={p.y + 27} textAnchor="middle" className={styles.nodeTitle}>{n.person.name}</text>
                <text x={p.x} y={p.y + 40} textAnchor="middle" className={styles.nodeMeta}>{n.person.role}</text>
                {tag && (
                  <g>
                    <rect x={p.x - 34} y={p.y - 40} width={68} height={15} rx={7} fill={ACCENT} />
                    <text x={p.x} y={p.y - 32} dy={3} textAnchor="middle" className={styles.tag}>{tag}</text>
                  </g>
                )}
                {hasReports.has(n.person.name) && (
                  <g className={styles.fold} onClick={(e) => { e.stopPropagation(); toggleFold(n.person.name); }}>
                    <rect x={p.x - (hidden ? 16 : 8)} y={p.y + 46} width={hidden ? 32 : 16} height={13} rx={6.5} fill={hidden ? INK : "#fff"} stroke={INK} strokeWidth={1} />
                    <text x={p.x} y={p.y + 52.5} dy={3} textAnchor="middle" className={styles.foldText} fill={hidden ? "#fff" : INK}>{hidden ? "+" + hidden : "\u2212"}</text>
                  </g>
                )}
              </g>
            );
          })}
        </g>
      </svg>
      <div className={styles.zoom}>
        <button type="button" className={styles.zoomBtn} onClick={() => zoomBy(1 / 1.3)} aria-label={t("dashboard.collabZoomOut")}>{"\u2212"}</button>
        <span className={styles.zoomPct}>{Math.round(cv.k * 100)}%</span>
        <button type="button" className={styles.zoomBtn} onClick={() => zoomBy(1.3)} aria-label={t("dashboard.collabZoomIn")}>+</button>
        <button type="button" className={styles.zoomBtn} data-wide="true" onClick={fitAll}>{t("dashboard.collabFitAll")}</button>
        <button type="button" className={styles.zoomBtn} data-wide="true" onClick={fitSelection} disabled={litNames.size === 0}>{t("dashboard.collabZoomSel")}</button>
        {collapsed.size > 0 && <button type="button" className={styles.zoomBtn} data-wide="true" onClick={() => setCollapsed(new Set())}>{t("dashboard.collabUnfold")}</button>}
      </div>
    </div>
  );
}
