"use client";
// One item of the Overview list as a grid card: its cover picture, title, who holds it and its status.
import { libraryCoverFor } from "@/features/cases/thumbs";
import type { OverviewItem } from "@/features/overview/items";
import { Chip } from "./Chip";
import { Face } from "./Face";
import { GlideTitle } from "./GlideTitle";
import { Marked } from "./Marked";
import { More } from "./More";
import { stageText } from "./overviewText";
import { rowClick, type RowCtx } from "./rowCtx";
import s from "./OverviewList.module.css";

export function OverviewCard({ i, ctx }: { i: OverviewItem; ctx: RowCtx }) {
  const { t } = ctx;
  const pic = libraryCoverFor(i.id);
  return (
    <div className={s.card} data-glide-host onClick={rowClick(i, ctx)} data-menu={ctx.pop && ctx.pop.id === i.id ? "true" : undefined}>
      <div className={s.cover}>
        {/* eslint-disable-next-line @next/next/no-img-element -- a local picture from public/feed/library */}
        {pic && <img src={pic.src} alt="" className={s.coverImg} loading="lazy" />}
        {pic && <span className={s.coverText}><span className={s.coverStat}>{pic.stat}</span><span className={s.coverHook}>{pic.hook}</span></span>}
        <span className={s.coverMore}><More i={i} ctx={ctx} /></span>
      </div>
      <GlideTitle className={s.cardTitle} href={ctx.href(i.path)} label={(i.key ? i.key + " " : "") + i.title}><Marked text={i.title} q={ctx.q} /></GlideTitle>
      <span className={s.cardMeta}>
        <span className={s.cardWho}>
          <Face name={i.desk.name} you={i.desk.you} small />
          <span className={s.cardSub}>{stageText(i, t)}</span>
        </span>
        <Chip i={i} ctx={ctx} />
      </span>
    </div>
  );
}
