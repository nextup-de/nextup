"use client";
// Who is looking and acting in WorkspaceProvider: the effective role and person, the name acts go out under,
// the viewer's seats and their email.
import { useMemo } from "react";
import type { Role } from "@/config/roles";
import { meFor, meOfSeat } from "@/features/auth/identity";
import type { Seed } from "@/features/company/types";
import type { T } from "@/i18n";
import type { TenantInfo, ViewerInfo } from "./types";
import { iniOf } from "./providerHelpers";

type Args = { seed: Seed; role: Role; leadAs: string | null; deptName: (id: string) => string; viewer?: ViewerInfo | null; t: T; tenant: TenantInfo };

export function usePersona({ seed, role, leadAs, deptName, viewer, t, tenant }: Args) {
  // The effective role + person. The team-leader role can be viewed as any desk holder (dev
  // panel -> "inbox of"), so a hand-over or an escalation can be followed into the other inbox.
  const persona = useMemo(() => {
    const rp = seed.personas.find((r) => r.id === role) ?? seed.personas[seed.personas.length - 1];
    // Server mode: the person is whoever is signed in, not a seed persona. Their name has to
    // match a name used in the company's seed, or derive.ts matches nothing - the admin
    // create-company action warns about that.
    if (viewer) {
      return {
        role: rp,
        who: { name: viewer.name, ini: iniOf(viewer.name), line: viewer.line || rp.who.line, handle: viewer.handle },
      };
    }
    const seat = leadAs ? seed.seats.find((s) => s.id === leadAs) : undefined;
    if (rp.id !== "leader" || !seat || (seat.userId !== null && seat.userId === rp.who.userId)) return { role: rp, who: rp.who };
    // The persona shown for a seat takes the seat's label; the route and the buddy only tell which line to print.
    const name = seat.label;
    const r = seed.routes.find((x) => x.ownerSeatId === seat.id) ?? seed.routes.find((x) => x.ownerRoleId === seat.roleId);
    const b = seed.buddies.find((x) => x.name === name);
    const bDept = b ? seed.depts.find((d) => d.name === b.dept)?.id : undefined;
    const pDept = r ? r.owner.dept : bDept ?? rp.dept;
    const line = r ? r.owner.role + " · " + deptName(r.owner.dept) : b ? t("dashboard.providerTeamLead", { dept: b.dept }) : t("dashboard.providerDeputy", { dept: deptName(pDept) });
    return { role: { ...rp, dept: pDept }, who: { name, ini: iniOf(name), line, handle: null, userId: seat.userId } };
  }, [seed, role, leadAs, deptName, viewer, t]);

  // Who is acting: the employee posts under their handle, everyone else by name.
  const actor = persona.role.id === "member" && persona.who.handle ? persona.who.handle : persona.who.name;
  const actorUserId = viewer ? viewer.userId : persona.who.userId ?? null;
  // Looking at a desk through the dev panel: that seat alone (and its role), whoever holds it.
  const me = useMemo(() => (leadAs && persona.who.userId !== (seed.personas.find((r) => r.id === "leader")?.who.userId ?? null) ? meOfSeat(leadAs, seed.seats) : meFor(actorUserId, seed.seats)), [leadAs, persona.who.userId, seed.personas, actorUserId, seed.seats]);
  const email = tenant.users?.find((u) => u.name === persona.who.name)?.email ?? null;
  return { persona, actor, actorUserId, me, email };
}
