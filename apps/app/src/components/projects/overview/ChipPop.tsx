"use client";
import Link from "next/link";
import type { OverviewItem } from "@/features/overview/items";
import type { RowCtx } from "./rowCtx";
import s from "./OverviewList.module.css";

export function ChipPop({ i, ctx, tone, text }: { i: OverviewItem; ctx: RowCtx; tone: string; text: string }) {
  const { t } = ctx; const st = i.status;
  const who = i.desk.name ?? t("projects.ovNoDesk");
  const lines: { text: string; hot?: boolean }[] = [];
  if (st.what === "blocked") {
    lines.push({ text: t("projects.ovPopBlocked", { count: st.n }), hot: true });
    lines.push({ text: t("projects.ovPopLead", { name: who }) });
  } else if (st.what === "late") {
    lines.push({ text: t("projects.ovLate", { count: st.n }), hot: true });
    lines.push({ text: t("projects.ovPopLead", { name: who }) });
  }
  const reminded = ctx.prefs.reminded.includes(i.id);
  return (
    <div className={s.pop} data-side="right" role="dialog" aria-label={text}>
      <div className={s.popHead}><span className={s.chip} data-tone={tone}>{text}</span></div>
      <ul className={s.popLines}>{lines.map((l, k) => <li key={k} data-hot={l.hot ? "true" : undefined}>{l.text}</li>)}</ul>
      <div className={s.popFoot}>
        {ctx.standIns && i.desk.name && !i.desk.you
          ? <button type="button" className={s.primarySm} disabled={reminded} onClick={() => ctx.setPrefs({ remind: i.id })}>{reminded ? t("projects.ovReminded", { name: who }) : t("projects.ovRemind", { name: who })}</button>
          : <span />}
        <Link className={s.link} href={ctx.href(i.path + "?tab=activity")}>{t("projects.ovHistory")}</Link>
      </div>
    </div>
  );
}
