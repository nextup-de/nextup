"use client";
// The Feed: the Claude Design handoff "Idea Feed", its markup and classes 1:1 (dc-convert ->
// Feed.module.css). Closed, a grid of cards - who raised it, where and when (once), a cover with the case's
// key number, the title and Support with its count - filtered by department chips, with site, unit and sort in
// one Filter menu (DESIGN_RULES §9). A card opens the idea page (/idea?id=), the one home of an idea; ?id= goes there straight away.
// Facts: the cases this viewer may see (derive.visibleTo), "this affects me too" as Support
// (act.affect), comments (act.comment). Covers come from a fixed library (features/cases/thumbs.ts).
// A card shows the case's latest event (features/cases/feed.ts latestActivity) only when it moved after it was raised:
// the raise is the "when" already on the card. Nothing here is a stand-in.
import { useRef } from "react";
import { ShowAll } from "@/components/ui/elements";
import { PageSkeleton } from "@/components/dashboard/shared/PageSkeleton";
import { useT } from "@/i18n/client";
import s from "./Feed.module.css";
import { useFeed } from "./useFeed";
import { FeedDeptChips } from "./FeedDeptChips";
import { FeedFilterMenu } from "./FeedFilterMenu";
import { FeedCard } from "./FeedCard";

export function FeedView({ initialId }: { initialId?: string } = {}) {
  const t = useT();
  const f = useFeed(initialId);
  const { cards, list, visible, split, view } = f;
  const rootRef = useRef<HTMLDivElement>(null);

  if (!f.ready || f.forward) return <PageSkeleton kind="dashboard" />;

  return (
    <div className={s.root} ref={rootRef}>
      <div className={s.page}>
        {/* One row: the department chips are the filter that shows; site, sort and the archive sit quietly on the right. */}
        <h1 className="nh-sr">{t("team.feedTitle")}</h1>
        <div className={s.bar}>
          <FeedDeptChips f={f} />
          <FeedFilterMenu f={f} />
        </div>

        <div className={s.cards}>
          {cards.shown.map((x, k) => <FeedCard key={x.c.id} x={x} k={k} latest={f.latestLine(x.activity)} avatars={f.avatars(x)} open={f.open} support={f.support} />)}
        </div>
        <ShowAll list={cards} showAll={(count) => t("common.showAll", { count })} showLess={t("common.showLess")} />
        {!list.length && <div className={s.empty}>
          {visible.length ? t("team.feedNoMatch") : split && view === "archive" ? t("team.feedNoArchive") : t("feed.emptyFeed")}
        </div>}
      </div>
    </div>
  );
}
