"use client";
// The raise page's place in the URL (raisePage.ts, View): which idea and which screen are open, the idea a
// new one follows up, and `nav` to go to another. Used by useRaiseState.ts.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import type { Workspace } from "@/components/workspace/types";
import { mayFollow } from "@/features/cases/links";
import { VIEWS, type View } from "./raisePage";

export function useRaiseNav(keptStage: "start" | "chat", cases: Workspace["S"]["cases"], userId: string | null) {
  const pathname = usePathname(), params = useSearchParams();
  const urlIdea = params.get("idea");
  // "Start a better idea from it": /raise?follows=<case>. Only the raiser of a no may follow it up; any other value is ignored and the page works as without it.
  const urlFollows = params.get("follows");
  const follows = useMemo(() => {
    const c = urlFollows ? cases.find((x) => x.id === urlFollows) : undefined;
    return c && mayFollow(c, userId) ? c : null;
  }, [urlFollows, cases, userId]);
  const urlView = params.get("view") ?? "";
  // An idea in the URL that this person cannot open (wiped by the demo's fresh start, or someone else's when the
  // back button replays a page as another person): the start page shows, and the URL is left as the history has it.
  const [missing, setMissing] = useState<string | null>(null);
  const shownIdea = urlIdea && urlIdea !== missing ? urlIdea : null;
  const stage = shownIdea ? "chat" : keptStage; // an idea in the URL is always the chat; without one, the start page or a first message on its way
  const view: View = VIEWS.includes(urlView) ? (urlView as View) : "chat";
  const looking = view === "preview"; // the last look is a window over the chat
  // Something still running when the page is left (an idea being sent) must not bring the visitor back when it ends.
  const onPage = useRef(true);
  useEffect(() => { onPage.current = true; return () => { onPage.current = false; }; }, []);
  // Go to an idea and a screen: `idea` undefined keeps the open one, null is the start page; another idea opens at its chat.
  const nav = useCallback((next: { idea?: string | null; view?: View }, how: "push" | "replace" = "push") => {
    if (!onPage.current) return;
    const q = new URLSearchParams(params.toString());
    const id = next.idea === undefined ? urlIdea : next.idea;
    const v = next.view ?? (next.idea !== undefined && next.idea !== urlIdea ? "chat" : view);
    if (id) q.set("idea", id); else q.delete("idea");
    if (id && v !== "chat") q.set("view", v); else q.delete("view");
    const qs = q.toString();
    // The browser's own history, which Next keeps in step with usePathname/useSearchParams: the view switches
    // at once, where router.push waits for a server round trip first.
    const url = pathname + (qs ? "?" + qs : "");
    if (how === "push") window.history.pushState(null, "", url); else window.history.replaceState(null, "", url);
  }, [params, urlIdea, view, pathname]);
  return { urlIdea, follows, setMissing, shownIdea, stage, view, looking, nav };
}
