"use client";
// Who to be, from the dev panel: view as another role, or look at the team-leader screens as another desk holder.
import { useCallback, type TransitionStartFunction } from "react";
import type { useRouter } from "next/navigation";
import { ROLE_HOME, type Role } from "@/config/roles";
import type { Seed } from "@/features/company/types";
import { setPrefs } from "@/lib/browser-prefs";
import { switchUserAction } from "@/server/actions/events";
import type { TenantInfo } from "@/components/workspace/types";

type Args = {
  seed: Seed; slug: string; dept: string; serverMode: boolean; tenant: TenantInfo; router: ReturnType<typeof useRouter>; href: (path: string) => string;
  closeAll: () => void; showToast: (msg: string) => void; startTransition: TransitionStartFunction;
};

export function usePersonaSwitch({ seed, slug, dept, serverMode, tenant, router, href, closeAll, showToast, startTransition }: Args) {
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

  return { setRole, setLeadAs };
}
