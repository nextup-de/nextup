"use client";
// The state of the simple shell's search (NavSearch): the filter, the cursor and what was opened last; what the card
// lists for the text typed, or the suggestions; and the keys. ↑↓ move, ↵ opens, esc clears the text, then closes.
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLook, useSearchText, useShell, useShellState } from "@/components/workspace/contexts";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n";
import { runSearch, tokens } from "@/features/search";
import { navbarIndex, type NavHit } from "@/components/shell/navbarIndex";

export type Filter = "all" | "Problem" | "Idea" | "Person";
const GROUP_LABEL: Record<NavHit["kind"], MessageKey> = { Problem: "shell.searchProblems", Idea: "shell.searchIdeas", Person: "shell.searchPeople", Team: "shell.searchTeams", Case: "shell.searchCases" };

type Section = { label: string; items: NavHit[] };

export function useNavSearch() {
  const look = useLook(), router = useRouter();
  const { setPop, setQ } = useShell();
  const q = useSearchText();
  const t = useT();
  const open = useShellState().pop === "search";
  const input = useRef<HTMLInputElement>(null), list = useRef<HTMLDivElement>(null);
  const [filter, setFilter] = useState<Filter>("all"), [cursor, setCursor] = useState(0);
  const [recent, setRecent] = useState<string[]>([]); // hrefs, newest first
  // Closing (button, backdrop, a link, Escape) puts the filter and the cursor back.
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) { setWasOpen(open); if (!open) { setFilter("all"); setCursor(0); } }

  const index = useMemo(() => navbarIndex(look), [look]);
  const query = q.trim();
  const toks = tokens(query);
  const matches = runSearch(index, query, { perGroup: Infinity, total: Infinity });
  const count = (f: Filter) => (f === "all" ? matches.length : matches.filter((r) => r.kind === f).length);

  // What the card lists: matches grouped by kind (All keeps the best four of each), or the suggestions.
  const sections: Section[] = [];
  if (query) {
    const shown = filter === "all" ? runSearch(index, query, { perGroup: 4, total: 12 }) : matches.filter((r) => r.kind === filter);
    for (const r of shown) {
      const label = t(GROUP_LABEL[r.kind]);
      const at = sections.find((x) => x.label === label);
      if (at) at.items.push(r); else sections.push({ label, items: [r] });
    }
  } else {
    const waiting = index.filter((r) => r.case?.yourMove && r.case.open).sort((a, b) => (b.case?.days ?? 0) - (a.case?.days ?? 0)).slice(0, 3);
    const last = recent.map((h) => index.find((r) => r.href === h)).filter((r): r is NavHit => !!r && !waiting.includes(r));
    if (waiting.length) sections.push({ label: t("shell.searchWaiting"), items: waiting });
    if (last.length) sections.push({ label: t("shell.searchRecent"), items: last });
  }
  const items = sections.flatMap((x) => x.items);
  const active = Math.min(cursor, Math.max(0, items.length - 1));

  const close = () => { setPop(null); setQ(""); };
  const pick = (r: NavHit) => {
    setRecent((hs) => [r.href, ...hs.filter((h) => h !== r.href)].slice(0, 3));
    close();
    router.push(r.href);
  };
  const choose = (f: Filter) => { setFilter(f); setCursor(0); input.current?.focus(); };

  useEffect(() => { if (open) { input.current?.focus(); input.current?.select(); } }, [open]);
  useEffect(() => { list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" }); }, [active]);

  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Escape") {
      e.preventDefault(); e.nativeEvent.stopImmediatePropagation(); // the provider's Escape would close everything at once
      if (q) { setQ(""); setCursor(0); } else close();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (items.length) setCursor((active + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length);
    } else if (e.key === "Enter" && items[active]) {
      e.preventDefault(); pick(items[active]);
    }
  };

  return { q, open, input, list, filter, setCursor, query, toks, matches, count, sections, items, active, close, pick, choose, onKey };
}
