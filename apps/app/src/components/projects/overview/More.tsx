"use client";
// An item's ⋯ menu: open it (or its board), copy its link, remind, ask, follow, comment, withdraw or leave.
import type { OverviewItem } from "@/features/overview/items";
import type { RowCtx } from "./rowCtx";
import s from "./OverviewList.module.css";

export function More({ i, ctx }: { i: OverviewItem; ctx: RowCtx }) {
  const { t } = ctx;
  const opened = ctx.pop?.kind === "more" && ctx.pop.id === i.id;
  const who = i.desk.name ?? "";
  const followed = ctx.prefs.followed.includes(i.id);
  const reminded = ctx.prefs.reminded.includes(i.id);
  const go = (path: string) => { ctx.setPop(null); ctx.open({ ...i, path }); };
  return (
    <span className={s.anchor} data-pop={opened ? "true" : undefined}>
      <button type="button" className={s.more} data-active={opened ? "true" : undefined} aria-haspopup="menu" aria-expanded={opened} aria-label={t("projects.ovMore", { title: i.title })} onClick={() => ctx.toggle({ id: i.id, kind: "more" })}>⋯</button>
      {opened && (
        <div className={s.menu} role="menu">
          <button type="button" role="menuitem" className={s.item} data-first="true" onClick={() => go(i.path)}><span>{i.kind === "idea" ? t("projects.ovOpenIdea") : t("projects.ovOpenProject")}</span><kbd>{t("projects.ovKeyEnter")}</kbd></button>
          {i.kind === "project" && <button type="button" role="menuitem" className={s.item} onClick={() => go(i.path + "?tab=board")}>{t("projects.ovOpenBoard")}</button>}
          <button type="button" role="menuitem" className={s.item} onClick={() => ctx.copy(i)}><span>{ctx.copied === i.id ? t("projects.ovCopied") : t("projects.ovCopyLink")}</span></button>
          <hr />
          {i.kind === "idea" && who && !i.desk.you && <button type="button" role="menuitem" className={s.item} disabled={reminded} onClick={() => ctx.setPrefs({ remind: i.id })}>{reminded ? t("projects.ovReminded", { name: who }) : t("projects.ovRemind", { name: who })}</button>}
          {i.kind === "project" && who && !i.desk.you && <button type="button" role="menuitem" className={s.item} onClick={() => go(i.path)}>{t("projects.ovAsk", { name: who })}</button>}
          <button type="button" role="menuitem" className={s.item} onClick={() => ctx.setPrefs({ follow: i.id })}><span>{t("projects.ovFollow")}</span>{followed && <span className={s.on}>{t("projects.ovOn")}</span>}</button>
          {i.kind === "idea" && <button type="button" role="menuitem" className={s.item} onClick={() => go(i.path)}>{t("projects.ovAddComment")}</button>}
          <hr />
          <button type="button" role="menuitem" className={s.item} data-danger="true" onClick={() => go(i.path)}>{i.kind === "idea" ? t("projects.ovWithdraw") : t("projects.ovLeave")}</button>
        </div>
      )}
    </span>
  );
}
