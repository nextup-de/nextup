"use client";
import type { NumberedBlock } from "@/features/ideas/brief";
import styles from "./IdeaDetail.module.css";
import { avatarTone } from "@/lib/avatar";
import { useT } from "@/i18n/client";
import { faceInitials } from "@/lib/utils/format";
import { Bar } from "./Bar";
import { Cites } from "./Cites";
import { PanelRow } from "./PanelRow";

export function Blocks({ blocks, srcId }: { blocks: NumberedBlock[]; srcId: string }) {
  const t = useT();
  return (
    <>
      {blocks.map((b, i) => {
        switch (b.t) {
          case "text":
            return <div key={i} className={styles.section}><span className={styles.label}>{b.h}</span><p className={styles.para}>{b.p}<Cites ns={b.cites} to={srcId} /></p></div>;
          case "facts":
            return <dl key={i} className={styles.panel}>{b.items.map((f) => <PanelRow key={f.k} k={f.k}>{f.v}<Cites ns={f.cites} to={srcId} /></PanelRow>)}</dl>;
          case "steps":
            return <dl key={i} className={styles.panel}>{b.items.map((s) => <PanelRow key={s.label} k={s.dur}>{s.label}<span className={styles.owner}> · {s.owner}</span><Cites ns={s.cites} to={srcId} /></PanelRow>)}</dl>;
          case "compare":
            return (
              <div key={i} className={`${styles.panel} ${styles.bars}`}>
                <span className={styles.panelSub}>{b.title}<Cites ns={b.cites} to={srcId} /></span>
                {b.rows.map((r) => <Bar key={r.label} label={r.label} pct={r.pct} display={r.display} wide />)}
              </div>
            );
          case "quote":
            return (
              <div key={i} className={styles.section}>
                <span className={styles.label}>{b.h}</span>
                <p className={`${styles.para} ${styles.quote}`}>“{b.q}”<Cites ns={b.cites} to={srcId} /></p>
                <div className={styles.quoteBy}><span className={styles.chip}><span className={styles.chipAvatar} data-avatar={avatarTone(b.who)}>{faceInitials(b.who)}</span>{b.who}</span><span className={styles.small}>{b.role}</span></div>
              </div>
            );
          case "split":
            return (
              <div key={i} className={`${styles.section} ${styles.split}`}>
                <div><span className={styles.label}>{t("leader.pullingUp")}</span>{b.ups.map((u) => <p key={u.t} className={styles.para}>{u.t}<Cites ns={u.cites} to={srcId} /></p>)}</div>
                <div><span className={styles.label}>{t("leader.holdingBack")}</span>{b.downs.map((u) => <p key={u.t} className={styles.para}>{u.t}<Cites ns={u.cites} to={srcId} /></p>)}</div>
              </div>
            );
        }
      })}
    </>
  );
}
