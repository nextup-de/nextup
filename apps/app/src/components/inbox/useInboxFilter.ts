"use client";
import { useState } from "react";

/** What the list shows: the search, the order, and the tab (To review or Following). */
export function useInboxFilter() {
  // Paper, "Inbox list · To review": a search behind its icon and the order of the ideas to decide (due first, or latest first).
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [latestFirst, setLatestFirst] = useState(false);
  // The Following tab (Kevin, 30 Nov 2026): the ideas where I added a step that waits on someone else. No tab strip while it is empty (§6).
  // null: not picked yet - To review, or Following while nothing waits to review (a member who only follows ideas, Kevin 1 Dec 2026).
  const [tab, setTab] = useState<"review" | "following" | null>(null);
  return { query, setQuery, searching, setSearching, latestFirst, setLatestFirst, tab, setTab };
}
