"use client";
// The Feed's state and its list (FeedView): the open or archived view, the department, site, unit and sort picked, the
// open menu, the cards they leave, and the way on to an idea - also from an old ?id= address.
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useState } from "react";
import { useCaseNames } from "@/components/workspace/useCaseNames";
import { useAct, useLook } from "@/components/workspace/contexts";
import { canOpen, visibleTo } from "@/components/dashboard/derive";
import { useCapped } from "@/components/ui/elements";
import { archiveOf, inView, type ListView } from "@/features/cases/discussion";
import { deptChips, inDept, inSite, inUnit, siteFilters, sortFeed, isMe as isBacker, unitFilters, type Activity, type FeedSort } from "@/features/cases/feed";
import { useT } from "@/i18n/client";
import { ideaPath } from "@/features/ideas/page-path";
import { ago, ALL_SITES, ALL_UNITS, feedItems, type FeedItem } from "./feedItems";

export function useFeed(initialId: string | undefined) {
  const t = useT();
  const names = useCaseNames();
  const look = useLook();
  const { seed, D, log, ready, actor, me, flag, href } = look;
  const act = useAct();
   // actor is the label I post under: shown, never compared
  const [view, setView] = useState<ListView>("open");
  const [dept, setDept] = useState("All");
  const [site, setSite] = useState(ALL_SITES);
  const [unit, setUnit] = useState(ALL_UNITS);
  const [sort, setSort] = useState<FeedSort>("relevant");
  const [menu, setMenu] = useState<"dept" | "filter" | null>(null);
  const router = useRouter();

  const { itemOf, unitIdOf } = feedItems(look);
  // With projects on, the feed shows what is still moving; what was decided sits in the Archive.
  const split = flag("projects");
  const everything = D.cases.filter((c) => visibleTo(look, c)).map(itemOf);
  const visible = split ? everything.filter((x) => inView(archiveOf(x.c), view)) : everything;
  const otherView: ListView = view === "open" ? "archive" : "open";
  const sites = siteFilters(seed), units = site === ALL_SITES ? [] : unitFilters(seed, site);
  const inSites = (x: FeedItem, id: string) => id === ALL_SITES || inSite(seed, unitIdOf(x.c), id);
  const bySite = visible.filter((x) => inSites(x, site) && (unit === ALL_UNITS || inUnit(unitIdOf(x.c), unit)));
  const list = sortFeed(bySite.filter((x) => inDept(x.tags, dept)), sort, log.day);
  const cards = useCapped(list, [view, dept, site, unit, sort].join("|"));
  const filtered = [site !== ALL_SITES, unit !== ALL_UNITS, sort !== "relevant"].filter(Boolean).length; // how many Filter choices differ from the start
  const deptCount = (d: string) => bySite.filter((x) => x.tags.includes(d)).length;
  const { chips: deptChipNames, more: moreDepts } = deptChips(seed, deptCount, dept); // at most three, the rest in a menu
  const chips = ["All", ...deptChipNames];

  const open = (id: string) => router.push(href(ideaPath(id)));
  const support = (x: FeedItem) => { act.affect(x.c.id); };
  // The latest-event line: what last happened, by whom (their desk role, else the event's label), and when. None
  // while the raise is the latest: the card already says when it was raised.
  const latestLine = (a: Activity | null): string | null => {
    if (!a || a.kind === "raised") return null;
    const when = ago(t, log.day - a.day);
    const who = (a.role ? names.roleTitle(a.role) : "") || a.label || t("feed.theDesk");
    if (a.kind === "thanked") return t("feed.latestThanked", { who, when, reason: a.text ?? "" });
    const key = { read: "feed.latestRead", asked: "feed.latestAsked", yes: "feed.latestYes", no: "feed.latestNo", handed: "feed.latestHanded", discussion: "feed.latestDiscussion", escalated: "feed.latestEscalated" } as const;
    return t(key[a.kind], { who, when });
  };
  // Supporter avatars: up to three, you first once you back it.
  const avatars = (x: FeedItem) => (x.supported ? [{ name: actor, me: true }, ...x.backing.filter((b) => !isBacker(b, me)).map((b) => ({ name: b.name, me: false }))] : x.backing.map((b) => ({ name: b.name, me: false }))).slice(0, 3);

  // An old address with ?id= (a notice, a shared link) goes on to the idea page, when the viewer may open that case.
  const forward = ready && initialId ? D.cases.find((k) => k.id === initialId && canOpen(look, k))?.id ?? null : null;
  useEffect(() => { if (forward) router.replace(href(ideaPath(forward))); }, [forward, router, href]);

  // Escape closes the open menu.
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.key === "Escape" && menu) setMenu(null);
  });
  useEffect(() => {
    const h = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  return {
    ready, forward, split, view, setView, otherView, dept, setDept, site, setSite, unit, setUnit, sort, setSort, menu, setMenu,
    everything, visible, sites, units, inSites, unitIdOf, bySite, list, cards, filtered, deptCount, moreDepts, chips,
    open, support, latestLine, avatars,
  };
}

export type Feed = ReturnType<typeof useFeed>;
