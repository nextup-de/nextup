// The inputs of the org, routing and goals editors: what a form hands to the rules (index.ts, goals.ts) and
// lib/db/org-edit.ts and goals-edit.ts write. Types only, no imports, so lib/db can read them without the rules.
export type UnitInput = { key: string; name: string; kind: string; headcount: number; parentId: string | null };
export type UnitPatch = Omit<UnitInput, "key">;
export type RoleInput = { orgUnitId: string; title: string; reportsToId: string | null; decides: string[]; spendLimitEur: number | null };
export type RouteInput = {
  key: string; type: string; keywords: string[]; ownerRoleId: string | null;
  deputyRoleId: string | null; buddyRoleId: string | null; wait: string;
};
export type GoalInput = {
  title: string; kpi: string; target: string; period: string;
  orgUnitId: string | null; keywords: string[];
};
