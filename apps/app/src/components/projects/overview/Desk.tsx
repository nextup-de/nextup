"use client";
// Who holds an item: you, nobody yet, or a name that opens a card about that person.
import type { OverviewItem } from "@/features/overview/items";
import { Face } from "./Face";
import { PersonCard } from "./PersonCard";
import type { RowCtx } from "./rowCtx";
import s from "./OverviewList.module.css";

export function Desk({ i, ctx }: { i: OverviewItem; ctx: RowCtx }) {
  const { t } = ctx;
  if (i.desk.you) return <span className={s.desk}><Face name={i.desk.name} you /><b>{t("projects.ovYou")}</b></span>;
  if (!i.desk.name) return <span className={s.muted}>{t("projects.ovNoDesk")}</span>;
  const opened = ctx.pop?.kind === "person" && ctx.pop.id === i.id;
  return (
    <span className={s.anchor} data-pop={opened ? "true" : undefined}>
      <button type="button" className={s.desk} data-active={opened ? "true" : undefined} aria-expanded={opened} onClick={() => ctx.toggle({ id: i.id, kind: "person" })}>
        <Face name={i.desk.name} you={false} />{i.desk.name}
      </button>
      {opened && <PersonCard i={i} ctx={ctx} />}
    </span>
  );
}
