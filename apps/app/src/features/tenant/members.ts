// A company's people, managed from inside the company (Settings -> Members): the rules, as pure
// functions. The database writes live in src/server/actions/members.ts.
import { ROLES, type Role } from "@/config/roles";
import type { T } from "@/i18n";
import type { NewPerson } from "./create";

export type Member = { id: string; name: string; email: string; role: Role };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isRole(value: string): value is Role {
  return (ROLES as readonly string[]).includes(value);
}

/** Everything wrong with adding this person, each a sentence in the language of `t`, so the form can show it all at once. */
export function validateNewMember(input: NewPerson, existing: readonly Member[], t: T): string[] {
  const problems: string[] = [];
  if (!input.name.trim()) problems.push(t("settings.memberEditNameRequired"));
  const email = input.email.trim().toLowerCase();
  if (!EMAIL.test(email)) {
    problems.push(t("settings.memberEmailInvalid", { email: input.email }));
  } else if (existing.some((m) => m.email.toLowerCase() === email)) {
    problems.push(t("settings.memberEmailInCompany", { email: input.email }));
  }
  if (!isRole(input.role)) problems.push(t("settings.memberPickRole"));
  return problems;
}

/**
 * Why this role change may not happen, or null when it may. Two ways to lock a company out of
 * its own settings: a manager demoting themselves by accident, and the last manager going.
 */
export function roleChangeProblem(people: readonly Member[], actorId: string, targetId: string, role: string, t: T): string | null {
  if (!isRole(role)) return t("settings.memberPickRole");
  const target = people.find((p) => p.id === targetId);
  if (!target) return t("settings.memberNoSuchPerson");
  if (target.role === role) return null;
  if (targetId === actorId) return t("settings.memberOwnRole");
  const managers = people.filter((p) => p.role === "manager").length;
  if (target.role === "manager" && managers <= 1) return t("settings.memberOnlyManager");
  return null;
}

/** Why this person may not be switched on again, or null when they may. Only someone inactive, never oneself. */
export function reactivateProblem(target: { name: string; active: boolean; pseudonymised?: boolean } | null, isSelf: boolean, t: T): string | null {
  if (!target) return t("settings.memberNoSuchPerson");
  if (isSelf) return t("settings.memberSelfReactivate");
  if (target.active) return t("settings.memberActiveAlready", { name: target.name });
  if (target.pseudonymised) return t("settings.memberPseudonymised", { name: target.name });
  return null;
}
