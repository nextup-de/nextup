// The company knowledge as plain rows, shared with the database layer (lib/db/knowledge.ts). No imports.

export type UnitRow = { id: string; key: string; name: string; kind: string; headcount: number; parentId: string | null; sort: number };
export type RoleRow = {
  id: string; orgUnitId: string; title: string; reportsToId: string | null;
  decides: string[]; spendLimitEur: number | null; skills: string[]; sort: number;
};
export type HolderRow = { id: string; roleId: string; name: string; userId: string | null; sort: number };
export type RuleRow = {
  id: string; key: string; type: string; keywords: string[];
  ownerRoleId: string; deputyRoleId: string | null; buddyRoleId: string | null; wait: string; sort: number;
};
export type GoalRow = {
  id: string; orgUnitId: string | null; parentId: string | null;
  title: string; kpi: string; target: string; period: string; keywords: string[]; sort: number;
};
export type Knowledge = { units: UnitRow[]; roles: RoleRow[]; holders: HolderRow[]; rules: RuleRow[]; goals: GoalRow[];
  /** Active users with a manager, for the deputy rule. */
  managers?: { userId: string; managerId: string }[];
};
export type Profile = { vision: string; mission: string; principles: string[]; businessModel: string };
