"use client";
// WorkspaceProvider's two page effects: a role that may not open this path is sent home (unless logout is under
// way: the ref it returns), and in server mode the page picks up what other people did.
import { useEffect, useRef } from "react";
import type { useRouter } from "next/navigation";
import { canAccess, ROLE_HOME, type Role } from "@/config/roles";
import { changesUnseen, hasOwnData } from "./ownData";
import type { Tab } from "./useCompanyLog";
import { askForChanges, changePoll, POLL_MS } from "./pollForChanges";

type Args = { ready: boolean; role: Role; appPath: string; router: ReturnType<typeof useRouter>; prefix: string; slug: string; serverMode: boolean; tab: Tab };

export function useAccessAndRefresh({ ready, role, appPath, router, prefix, slug, serverMode, tab }: Args) {
  // Only the poll and the way back below refresh by hand. The server actions here end in revalidatePath or bring what is new
  // (useAppend.ts), so their answer already carries the page as it now is (node_modules/next/dist/docs: revalidatePath, "Server
  // Functions"). A router.refresh() after one is a second fetch of the old address: when it lands after the
  // click that follows (Open the case, a row in the inbox, another person in the dev panel), Next goes back
  // to that address or falls back to loading the whole page - the e2e:live smoke on staging hung on both.
  const router_refresh = router.refresh;

  // Set by logout: the persona is being forgotten and the login page is next, so the access
  // check below must not send a manager on /dashboard "home" as whatever role the URL guessed.
  const leaving = useRef(false);

  // Roles are data: a role that may not open this path is sent home.
  useEffect(() => {
    if (ready && !leaving.current && !canAccess(role, appPath)) router.replace(prefix + ROLE_HOME[role]);
  }, [ready, role, appPath, router, prefix]);

  // Server mode: pick up what other people did. Without this, two testers each see only their
  // own writes until they reload by hand - which is the whole thing this change exists to fix.
  // A hidden tab does nothing at all, so a forgotten one costs nothing; it asks at once when it is looked at again.
  // The page is loaded anew only when it is no longer what the server would send (pollForChanges.ts).
  const path = useRef(appPath);
  useEffect(() => { path.current = appPath; }, [appPath]);
  useEffect(() => {
    if (!serverMode) return;
    const poll = changePoll({
      ask: (all) => askForChanges(slug, all), shown: tab.held, readsMore: () => changesUnseen(path.current), refresh: router_refresh, now: Date.now,
    });
    let timer: ReturnType<typeof setInterval> | undefined;
    const rest = () => { clearInterval(timer); timer = undefined; };
    const wake = () => { rest(); if (document.visibilityState === "visible") timer = setInterval(() => void poll(), POLL_MS); };
    const turned = () => { wake(); if (document.visibilityState === "visible") void poll(); };
    wake();
    document.addEventListener("visibilitychange", turned);
    return () => { rest(); document.removeEventListener("visibilitychange", turned); };
  }, [serverMode, slug, router_refresh, tab]);

  // Going back shows a page as it was read then. One with data of its own is read again when this tab has written since.
  const back = useRef(false);
  useEffect(() => {
    const popped = () => { back.current = true; };
    window.addEventListener("popstate", popped);
    return () => window.removeEventListener("popstate", popped);
  }, []);
  useEffect(() => {
    if (back.current && serverMode && tab.ahead() && hasOwnData(appPath)) router_refresh();
    back.current = false;
  }, [appPath, serverMode, tab, router_refresh]);
  return leaving;
}
