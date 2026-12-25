"use client";
// Log out, from the account menu: forget the persona in this browser and go back to the company login. The event log stays.
import { useCallback, type RefObject, type TransitionStartFunction } from "react";
import type { useRouter } from "next/navigation";
import { clearPrefs } from "@/lib/browser-prefs";
import { signOut } from "@/server/actions/auth";
import type { Sheet } from "./types";

type Args = {
  slug: string; serverMode: boolean; router: ReturnType<typeof useRouter>; href: (path: string) => string; leavingRef: RefObject<boolean>;
  /** What else this tab holds for the person who leaves. */
  forget: (slug: string) => void;
  closeAll: () => void; setSheet: (s: Sheet | null) => void; startTransition: TransitionStartFunction;
};

export function useLogout({ slug, serverMode, router, href, leavingRef, forget, closeAll, setSheet, startTransition }: Args) {
  // `leavingRef` (useAccessAndRefresh's `leaving`) first: clearing the prefs drops the role to the page-load guess,
  // and without the flag the access effect would bounce a manager or team leader back to that role's home
  // instead of the login page (the employee never noticed - /raise is open to every role).
  return useCallback(() => {
    leavingRef.current = true;
    clearPrefs(slug);
    forget(slug);
    closeAll(); setSheet(null);
    if (serverMode) {
      // Clears the cookie server-side and redirects; a client-side push would leave the session.
      startTransition(async () => { await signOut(slug); });
      return;
    }
    router.push(href("/login"));
  }, [slug, closeAll, router, href, serverMode, leavingRef, forget, setSheet, startTransition]);
}
