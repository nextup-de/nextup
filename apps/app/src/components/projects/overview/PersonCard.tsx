"use client";
import Link from "next/link";
import { initialsOf } from "@/components/dashboard/leader/IdeaParts";
import { deskStats, type OverviewItem } from "@/features/overview/items";
import { avatarTone } from "@/lib/avatar";
import type { RowCtx } from "./rowCtx";
import s from "./OverviewList.module.css";

export function PersonCard({ i, ctx }: { i: OverviewItem; ctx: RowCtx }) {
  const { t } = ctx;
  const name = i.desk.name ?? "";
  const stats = deskStats(ctx.items, name);
  const role = ctx.items.find((x) => x.desk.name === name && x.stage.kind === "desk" && x.stage.role)?.stage;
  const link = ctx.personLink(i.desk.userId);
  return (
    <div className={s.pop} data-side="left" role="dialog" aria-label={name}>
      <div className={s.personHead}>
        <span className={s.faceLg} data-avatar={avatarTone(name)}>{initialsOf(name)}</span>
        <span className={s.personName}><b>{name}</b>{role && role.kind === "desk" && role.role && <span>{role.role}</span>}</span>
      </div>
      <div className={s.personStats}>
        <span><b>{stats.held}</b><span>{t("projects.ovHeld")}</span></span>
        {stats.late > 0 && <span data-late="true"><b>{stats.late}</b><span>{t("projects.ovHeldLate")}</span></span>}
      </div>
      <div className={s.popFoot}>
        {link ? <Link className={s.soft} href={ctx.href(link)}>{t("projects.ovProfile")}</Link> : <span />}
        <button type="button" className={s.link} onClick={() => { ctx.setPerson(name); ctx.setPop(null); }}>{t("projects.ovShowTheirs")}</button>
      </div>
    </div>
  );
}
