"use client";
// The way of one event to the server and of its answer into this tab: what is new for the viewer when the server is sure of it
// (server/shell-news.ts), else the page as it now is.
import { useCallback, useEffect, useRef } from "react";
import { appendEventAction, type AppendInput, type AppendOutcome } from "@/server/actions/events";
import { hasOwnData } from "./ownData";
import type { Tab } from "./useCompanyLog";

type Args = { appPath: string; tab: Tab; refresh: () => void };

export function useAppend({ appPath, tab, refresh }: Args): (input: AppendInput) => Promise<AppendOutcome> {
  const path = useRef(appPath);
  useEffect(() => { path.current = appPath; }, [appPath]);
  // One after the other, as Next sends actions anyway: the second one says what the tab has with the first one's news.
  const last = useRef<Promise<unknown> | null>(null);
  return useCallback(async (input) => {
    const before = last.current;
    const run = (async () => {
      if (before) await before;
      const held = hasOwnData(path.current) ? undefined : tab.held();
      const res = await appendEventAction({ ...input, held });
      if (res.ok && res.news) {
        tab.addNews(res.news);
        if (hasOwnData(path.current)) refresh(); // the person moved on meanwhile, to a page read before the write
      }
      return res;
    })();
    const settled = run.then(() => undefined, () => undefined);
    last.current = settled;
    void settled.then(() => { if (last.current === settled) last.current = null; });
    return run;
  }, [tab, refresh]);
}
