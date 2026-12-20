"use client";
// One item of the Overview list as a table row: picture and title, stage with its bar, last change, desk, status.
import { libraryCoverFor } from "@/features/cases/thumbs";
import type { OverviewItem } from "@/features/overview/items";
import type { T } from "@/i18n";
import { Chip } from "./Chip";
import { Desk } from "./Desk";
import { GlideTitle } from "./GlideTitle";
import { Marked } from "./Marked";
import { More } from "./More";
import { phoneMeta, stageText } from "./overviewText";
import { rowClick, type RowCtx } from "./rowCtx";
import s from "./OverviewList.module.css";

export function OverviewRow({ i, ctx }: { i: OverviewItem; ctx: RowCtx }) {
  const { t } = ctx;
  return (
    <div className={s.row} role="row" data-glide-host onClick={rowClick(i, ctx)} data-menu={ctx.pop && ctx.pop.id === i.id ? "true" : undefined}>
      <span role="cell" className={s.cName}>
        <Thumb i={i} />
        <span className={s.nameText}>
          <GlideTitle className={s.rowTitle} href={ctx.href(i.path)} label={(i.key ? i.key + " " : "") + i.title}><Marked text={i.title} q={ctx.q} /></GlideTitle>
          <span className={s.phoneMeta}>{phoneMeta(i, t)}</span>
        </span>
      </span>
      <span role="cell" className={s.cStage}><StageCell i={i} t={t} /></span>
      <span role="cell" className={s.cUpdated}>{ctx.ago(i.updatedDay)}</span>
      <span role="cell" className={s.cDesk}><Desk i={i} ctx={ctx} /></span>
      <span role="cell" className={s.cStatus}>
        <Chip i={i} ctx={ctx} />
        <More i={i} ctx={ctx} />
      </span>
    </div>
  );
}

function Thumb({ i }: { i: OverviewItem }) {
  const pic = libraryCoverFor(i.id);
  return (
    <span className={s.thumb}>
      {/* eslint-disable-next-line @next/next/no-img-element -- a local picture from public/feed/library */}
      {pic && <img src={pic.src} alt="" loading="lazy" />}
    </span>
  );
}

function StageCell({ i, t }: { i: OverviewItem; t: T }) {
  const st = i.stage;
  if (st.kind === "desk") return <>{stageText(i, t)}</>;
  const pct = (n: number) => (st.total > 0 ? (100 * n) / st.total : 0);
  const full = st.status === "measuring" || st.status === "measured" || st.status === "recognised";
  return (
    <span className={s.stage}>
      <span>{stageText(i, t)}</span>
      <span className={s.bar} aria-hidden="true">
        <span className={s.barDone} style={{ width: (full ? 100 : pct(st.done)) + "%" }} />
        {!full && st.blocked > 0 && <span className={s.barBlocked} style={{ width: pct(st.blocked) + "%" }} />}
      </span>
    </span>
  );
}
