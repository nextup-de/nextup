"use client";
// The mind map of the collaboration page: the pick in the middle, its people or projects around it.
import { avatarTone } from "@/lib/avatar";
import { useT } from "@/i18n/client";
import { ini } from "@/lib/utils/format";
import styles from "./CollaborationView.module.css";
import { ACCENT, ASPECT, INK, MCX, MCY, MH, MUTE, MW, satellite, spoke, wrap2 } from "./collaboration";
import type { CollabModel } from "./collabModel";

export function CollabMindMap({ m }: { m: CollabModel }) {
  const t = useT();
  const { st, sp, sats, centre, centreR, centreSub } = m;
  return (
    <svg key={st ? st.id : sp?.name} viewBox={"0 0 " + MW + " " + MH} className={styles.mind} preserveAspectRatio={ASPECT} role="img" aria-label={t("dashboard.collabMindMap")}>
      {sats.map((s, i) => { const p = satellite(i, sats.length); return <path key={"s" + s.key} d={spoke(p.x, p.y)} fill="none" stroke={s.stroke} strokeWidth={s.hot ? 2.2 : 1.6} strokeDasharray={s.dash} strokeLinecap="round" />; })}
      <g className={styles.node} data-avatar={sp ? avatarTone(sp.name) : undefined}>
        {sp ? <circle cx={MCX} cy={MCY} r={centreR} className={styles.dot} data-lit="true" /> : <circle cx={MCX} cy={MCY} r={centreR} fill={INK} />}
        {sp ? (
          <text x={MCX} y={MCY} dy={5} textAnchor="middle" className={styles.centreIni}>{ini(sp.name)}</text>
        ) : (
          centre.map((line, k) => <text key={k} x={MCX} y={MCY + (k - (centre.length - 1) / 2) * 13} dy={4} textAnchor="middle" className={styles.centreText}>{line}</text>)
        )}
        <text x={MCX} y={MCY + centreR + 15} textAnchor="middle" className={styles.nodeMeta}>{centreSub}</text>
      </g>
      {sats.map((s, i) => {
        const p = satellite(i, sats.length);
        const below = p.y >= MCY;
        return (
          <g key={s.key} className={styles.node} onClick={s.onClick} data-avatar={s.kind === "person" ? avatarTone(s.label) : undefined}>
            {s.hot && <circle cx={p.x} cy={p.y} r={s.kind === "person" ? 22 : 20} fill="none" stroke={ACCENT} strokeWidth={2.2} />}
            {s.kind === "person" ? (
              <>
                <circle cx={p.x} cy={p.y} r={16} className={styles.dot} />
                <text x={p.x} y={p.y} dy={4} textAnchor="middle" className={styles.nodeIni}>{ini(s.label)}</text>
              </>
            ) : (
              <>
                <circle cx={p.x} cy={p.y} r={14} fill={s.stroke === MUTE ? "#fff" : s.stroke} stroke={INK} strokeWidth={1.2} strokeDasharray={s.dash} />
                <text x={p.x} y={p.y} dy={4} textAnchor="middle" className={styles.nodeNum} data-light={s.stroke === MUTE ? "true" : undefined}>{i + 1}</text>
              </>
            )}
            <text x={p.x} y={below ? p.y + 30 : p.y - 37} textAnchor="middle" className={styles.nodeTitle}>{s.kind === "project" ? wrap2(s.label, 24)[0] : s.label}</text>
            <text x={p.x} y={below ? p.y + 42 : p.y - 23} textAnchor="middle" className={styles.nodeMeta}>{s.tag ? s.tag : s.sub}</text>
          </g>
        );
      })}
    </svg>
  );
}
