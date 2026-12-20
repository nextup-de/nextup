"use client";
// An item's status chip: "Your move" links to it; a chip that explains itself opens a popover saying why.
import Link from "next/link";
import type { OverviewItem } from "@/features/overview/items";
import { verdictWord } from "@/features/projects/views";
import { ChipPop } from "./ChipPop";
import type { RowCtx } from "./rowCtx";
import s from "./OverviewList.module.css";

const CHIP_TONE: Record<OverviewItem["status"]["what"], string> = {
  yourMove: "move", pastPromise: "late", late: "late", blocked: "late", daysLeft: "plain", recognised: "good", verdict: "plain", due: "plain", none: "none",
};

function chipText(i: OverviewItem, ctx: RowCtx): string | null {
  const { t } = ctx; const st = i.status;
  switch (st.what) {
    case "yourMove": return t("projects.ovYourMove");
    case "pastPromise": return t("projects.ovPastPromise");
    case "daysLeft": return t("projects.ovDaysLeft", { count: st.n });
    case "blocked": return t("projects.ovBlocked", { count: st.n });
    case "late": return t("projects.ovLate", { count: st.n });
    case "recognised": return t("projects.ovRecognised");
    case "verdict": return verdictWord(st.verdict, ctx.locale);
    case "due": return t("projects.ovDue", { day: ctx.f(st.day) });
    default: return null;
  }
}

export function Chip({ i, ctx }: { i: OverviewItem; ctx: RowCtx }) {
  const text = chipText(i, ctx);
  if (!text) return null;
  const st = i.status;
  if (st.what === "yourMove") return <Link className={s.move} href={ctx.href(i.kind === "project" ? i.path + "?tab=board" : i.path)}>{text}</Link>;
  const tone = CHIP_TONE[st.what] + (st.what === "daysLeft" && st.n <= 1 ? "-warn" : "") + (st.what === "verdict" && st.verdict === "better" ? "-good" : "");
  const explains = st.what === "pastPromise" || st.what === "daysLeft" || st.what === "blocked" || st.what === "late";
  if (!explains) return <span className={s.chip} data-tone={tone}>{text}</span>;
  const opened = ctx.pop?.kind === "chip" && ctx.pop.id === i.id;
  return (
    <span className={s.anchor} data-pop={opened ? "true" : undefined}>
      <button type="button" className={s.chip} data-tone={tone} data-active={opened ? "true" : undefined} aria-expanded={opened} onClick={() => ctx.toggle({ id: i.id, kind: "chip" })}>{text}</button>
      {opened && <ChipPop i={i} ctx={ctx} tone={tone} text={text} />}
    </span>
  );
}
