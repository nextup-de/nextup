"use client";
import Link from "next/link";
import type { OverviewItem } from "@/features/overview/items";
import type { RowCtx } from "./rowCtx";
import s from "./OverviewList.module.css";

export function ChipPop({ i, ctx, tone, text }: { i: OverviewItem; ctx: RowCtx; tone: string; text: string }) {
  const { t, f } = ctx; const st = i.status;
  const who = i.desk.name ?? t("projects.ovNoDesk");
  const lines: { text: string; hot?: boolean }[] = [];
  let head: string | null = null;
  if (st.what === "pastPromise") {
    head = t("projects.ovPopOver", { count: st.n });
    lines.push({ text: t("projects.ovPopOnDesk", { name: who }) });
    if (i.stage.kind === "desk" && i.stage.movedUp && i.stage.role) lines.push({ text: t("projects.ovPopMovedUp", { role: i.stage.role }) });
    lines.push({ text: t("projects.ovPopNoAnswer", { name: i.stage.kind === "desk" && i.stage.movedUp && i.stage.role ? i.stage.role : who }), hot: true });
  } else if (st.what === "daysLeft") {
    lines.push({ text: t("projects.ovPopOnDesk", { name: who }) });
    lines.push({ text: t("projects.ovPopLeft", { count: st.n, day: f(ctx.today + st.n) }) });
  } else if (st.what === "blocked") {
    lines.push({ text: t("projects.ovPopBlocked", { count: st.n }), hot: true });
    lines.push({ text: t("projects.ovPopLead", { name: who }) });
  } else if (st.what === "late") {
    lines.push({ text: t("projects.ovLate", { count: st.n }), hot: true });
    lines.push({ text: t("projects.ovPopLead", { name: who }) });
  }
  const reminded = ctx.prefs.reminded.includes(i.id);
  return (
    <div className={s.pop} data-side="right" role="dialog" aria-label={text}>
      <div className={s.popHead}><span className={s.chip} data-tone={tone}>{text}</span>{head && <b>{head}</b>}</div>
      <ul className={s.popLines}>{lines.map((l, k) => <li key={k} data-hot={l.hot ? "true" : undefined}>{l.text}</li>)}</ul>
      <div className={s.popFoot}>
        {i.desk.name && !i.desk.you
          ? <button type="button" className={s.primarySm} disabled={reminded} onClick={() => ctx.setPrefs({ remind: i.id })}>{reminded ? t("projects.ovReminded", { name: who }) : t("projects.ovRemind", { name: who })}</button>
          : <span />}
        <Link className={s.link} href={ctx.href(i.kind === "project" ? i.path + "?tab=activity" : i.path)}>{t("projects.ovHistory")}</Link>
      </div>
    </div>
  );
}
