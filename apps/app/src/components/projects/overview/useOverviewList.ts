"use client";
// The Overview list's state: the pill in the address (?show=), the search, the person filter, the open popover, list or
// grid (always a list on a phone), the keys ("/" finds, Escape closes), and what the rows share (RowCtx).
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useDemo } from "@/components/dashboard/DemoProvider";
import {
  deskItems, isShow, searchItems, showCounts, showItems, sortItems,
  type OverviewItem, type Show,
} from "@/features/overview/items";
import { useLocale, useT } from "@/i18n/client";
import { useOverviewPrefs } from "./overviewListPrefs";
import type { Pop, RowCtx } from "./rowCtx";

type View = "list" | "grid";

const PHONE = "(max-width: 760px)";
const onPhoneChange = (fn: () => void) => { const m = window.matchMedia(PHONE); m.addEventListener("change", fn); return () => m.removeEventListener("change", fn); };
const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);

export function useOverviewList(items: OverviewItem[]) {
  const t = useT();
  const locale = useLocale();
  const { S, f, href, tenant } = useDemo();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const showParam = params.get("show");
  const show: Show = isShow(showParam) ? showParam : "all";
  const [prefs, setPrefs] = useOverviewPrefs(tenant.slug);
  const [q, setQ] = useState("");
  const [person, setPerson] = useState<string | null>(null);
  const [pop, setPop] = useState<Pop>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const phone = useSyncExternalStore(onPhoneChange, () => window.matchMedia(PHONE).matches, () => false);
  const view: View = phone ? "list" : prefs.view;

  // "/" finds, Escape closes a menu first, then clears the search.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "/" && !isTyping(e.target)) { e.preventDefault(); searchRef.current?.focus(); }
      if (e.key === "Escape") { if (pop) setPop(null); else if (q) setQ(""); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pop, q]);
  // A click outside an open menu or popover closes it.
  useEffect(() => {
    if (!pop) return;
    const onDown = (e: MouseEvent) => { if (!(e.target instanceof Element) || !e.target.closest("[data-pop]")) setPop(null); };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [pop]);

  const setShow = (next: Show) => {
    const p = new URLSearchParams(params.toString());
    if (next === "all") p.delete("show"); else p.set("show", next);
    const qs = p.toString();
    router.replace(pathname + (qs ? "?" + qs : ""), { scroll: false });
  };

  const found = useMemo(() => {
    const byPerson = person ? deskItems(items, person) : items;
    return searchItems(byPerson, q);
  }, [items, person, q]);
  const counts = showCounts(found);
  const shown = sortItems(showItems(found, show), prefs.sort, prefs.dir);
  const toggle = (next: Pop) => setPop((was) => (was && next && was.kind === next.kind && was.id === next.id ? null : next));
  const open = (i: OverviewItem) => router.push(href(i.path));
  const copy = (i: OverviewItem) => {
    void navigator.clipboard?.writeText(window.location.origin + href(i.path));
    setCopied(i.id);
    window.setTimeout(() => setCopied((c) => (c === i.id ? null : c)), 1600);
  };
  const ago = (day: number) => {
    const d = S.day - day;
    if (d <= 0) return t("projects.ovToday");
    if (d === 1) return t("projects.ovYesterday");
    return d < 14 ? t("projects.ovDaysAgo", { count: d }) : f(day);
  };
  const ctx: RowCtx = { t, f, today: S.day, locale, q, ago, href, pop, toggle, setPop, open, copy, copied, prefs, setPrefs, items, setPerson, personLink: (userId) => (userId && tenant.personLinks?.[userId] ? "/people/" + encodeURIComponent(userId) : null) };

  return { show, setShow, q, setQ, person, setPerson, setPrefs, searchRef, view, counts, shown, ctx };
}
