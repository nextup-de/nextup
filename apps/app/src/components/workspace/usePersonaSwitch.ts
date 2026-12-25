"use client";
// Who to be, from the dev panel and the account menu: view as another role, look at the team-leader screens
// as another desk holder, or log out.
import { useCallback, type RefObject, type TransitionStartFunction } from "react";
import type { useRouter } from "next/navigation";
import { ROLE_HOME, type Role } from "@/config/roles";
import type { Seed } from "@/features/company/types";
import { clearDemoSwitch } from "@/components/demo/demo-switch";
import { clearPrefs, setPrefs } from "@/lib/browser-prefs";
import { signOut } from "@/server/actions/auth";
import { switchUserAction } from "@/server/actions/events";
import type { Sheet, TenantInfo } from "./types";

type Args = {
  seed: Seed; slug: string; dept: string; serverMode: boolean; tenant: TenantInfo; router: ReturnType<typeof useRouter>; href: (path: string) => string;
  leavingRef: RefObject<boolean>; closeAll: () => void; setSheet: (s: Sheet | null) => void; showToast: (msg: string) => void; startTransition: TransitionStartFunction;
};

export function usePersonaSwitch({ seed, slug, dept, serverMode, tenant, router, href, leavingRef, closeAll, setSheet, showToast, startTransition }: Args) {
  const setRole = useCallback((r: Role) => {
    const rp = seed.personas.find((x) => x.id === r);
    // Server mode: the role comes from the session, so "viewing as" has to actually become
    // somebody else. Only allowed while the company is in demo stage - the action checks.
    if (serverMode) {
      // The persona's own person first (Team leader is T. Vogel, as without a database): the users
      // come sorted by name, so the first leader would be H. Sander, whose inbox the demo never fills.
      const target = tenant.users?.find((u) => u.role === r && u.id && u.name === rp?.who.name) ?? tenant.users?.find((u) => u.role === r && u.id);
      if (!target?.id) { showToast("No " + r + " in this company to switch to."); return; }
      closeAll();
      startTransition(async () => {
        const res = await switchUserAction(slug, target.id!);
        if (!res.ok) { showToast(res.error); return; }
        router.push(href(ROLE_HOME[r]));
      });
      return;
    }
    setPrefs(slug, { role: r, leadAs: null, dept: rp?.dept ?? dept });
    closeAll();
    router.push(href(ROLE_HOME[r]));
  }, [seed.personas, slug, dept, closeAll, router, href, serverMode, tenant.users, showToast, startTransition]);

  // Dev panel: look at the team-leader screens as another desk holder.
  const setLeadAs = useCallback((seatId: string) => {
    const seat = seed.seats.find((s) => s.id === seatId);
    if (!seat) return;
    if (serverMode) {
      const target = seat.userId ? tenant.users?.find((u) => u.id === seat.userId) : undefined;
      if (!target?.id) { showToast(seat.label + " is seed data, not a person who can sign in here."); return; }
      closeAll();
      startTransition(async () => {
        const res = await switchUserAction(slug, target.id!);
        if (!res.ok) { showToast(res.error); return; }
        router.push(href(ROLE_HOME.leader));
      });
      return;
    }
    const lead = seed.personas.find((r) => r.id === "leader");
    const r = seed.routes.find((x) => x.ownerSeatId === seat.id) ?? seed.routes.find((x) => x.ownerRoleId === seat.roleId);
    const b = seed.buddies.find((x) => x.name === seat.label);
    const nextDept = r ? r.owner.dept : b ? (seed.depts.find((d) => d.name === b.dept)?.id ?? lead?.dept ?? "PRD") : lead?.dept ?? "PRD";
    setPrefs(slug, { role: "leader", leadAs: lead && seat.userId !== null && seat.userId === lead.who.userId ? null : seat.id, dept: nextDept });
    closeAll();
    router.push(href(ROLE_HOME.leader));
  }, [seed, slug, closeAll, router, href, serverMode, tenant.users, showToast, startTransition]);

  // Log out: forget the persona in this browser and go back to the company login. Demo log stays.
  // `leavingRef` (useAccessAndRefresh's `leaving`) first: clearing the prefs drops the role to the page-load guess,
  // and without the flag the access effect would bounce a manager or team leader back to that role's home
  // instead of the login page (the employee never noticed - /raise is open to every role).
  const logout = useCallback(() => {
    leavingRef.current = true;
    clearPrefs(slug);
    clearDemoSwitch(slug);
    closeAll(); setSheet(null);
    if (serverMode) {
      // Clears the cookie server-side and redirects; a client-side push would leave the session.
      startTransition(async () => { await signOut(slug); });
      return;
    }
    router.push(href("/login"));
  }, [slug, closeAll, router, href, serverMode, leavingRef, setSheet, startTransition]);

  return { setRole, setLeadAs, logout };
}
