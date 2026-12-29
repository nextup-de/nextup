// The four structure files of the CSV import and export. Pure: file texts and the company's current
// structure in, every error (file, line, column, message key) and a plan of adds and changes out. Nothing
// here writes; lib/db/structure-csv.ts applies a plan. Matching: units and routes by key, roles by unit key
// + title, members by email. An import never deletes.
import type { Knowledge } from "@/features/knowledge";
import { keywordsRule, ROUTE_KEY, UNIT_KEY, UNIT_KINDS } from "@/features/org-edit";
import type { MessageKey } from "@/i18n";
import { parseCsv, writeCsv } from "./csv";
import { isEmail } from "@/lib/utils/guards";

export const KINDS = ["units", "roles", "members", "routes"] as const;
export type FileKind = (typeof KINDS)[number];
export type StructureFiles = Partial<Record<FileKind, string>>;

export const MAX_ROWS = 5000;
export const MAX_BYTES = 5 * 1024 * 1024;

export const COLUMNS: Record<FileKind, readonly string[]> = {
  units: ["key", "name", "kind", "parent_key", "headcount"],
  roles: ["unit_key", "title", "reports_to_unit_key", "reports_to_title", "seats", "spend_limit_eur", "decides"],
  members: ["name", "email", "department", "app_role", "language", "seat_unit_key", "seat_role_title"],
  routes: ["key", "keywords", "owner_unit_key", "owner_role_title"],
};
const REQUIRED: Record<FileKind, readonly string[]> = {
  units: ["key", "name", "kind"],
  roles: ["unit_key", "title"],
  members: ["name", "email"],
  routes: ["key", "keywords", "owner_unit_key", "owner_role_title"],
};

export type ImportMessage = Extract<MessageKey, `settingsImport.err${string}`>;
/** `line` 0 and `column` "" for an error that belongs to the whole file. */
export type CsvError = { file: FileKind; line: number; column: string; message: ImportMessage; values?: Record<string, string | number> };

export type MemberRow = {
  id: string; name: string; email: string; dept: string; role: string; locale: string | null; active: boolean;
  /** An IT console admin: an import never changes their role. */
  isStackAdmin?: boolean;
};
export type Current = Knowledge & { members: MemberRow[] };
export type RoleRef = { unitKey: string; title: string };

export type UnitPlan = { op: "add" | "change"; line: number; key: string; name: string; kind: string; headcount: number; parentKey: string | null };
export type RolePlan = {
  op: "add" | "change"; line: number; unitKey: string; title: string; reportsTo: RoleRef | null;
  decides: string[]; spendLimitEur: number | null; seats: number | null;
};
export type MemberPlan = {
  op: "add" | "change"; line: number; name: string; email: string; dept: string; role: string; locale: string | null; seat: RoleRef | null;
};
export type RoutePlan = { op: "add" | "change"; line: number; key: string; keywords: string[]; owner: RoleRef };

export type Plan = {
  units: UnitPlan[]; roles: RolePlan[]; members: MemberPlan[]; routes: RoutePlan[];
  /** Rows that match the current structure exactly. */
  same: Record<FileKind, number>;
  /** Columns of each file that are not part of the layout; they are ignored. */
  ignored: Partial<Record<FileKind, string[]>>;
  /** Rows read per file. */
  rows: Partial<Record<FileKind, number>>;
};
export type CheckResult = { ok: boolean; errors: CsvError[]; plan: Plan };

const sep = "\u0000";
const roleId = (r: RoleRef) => `${r.unitKey}${sep}${r.title}`;
const integer = (s: string, max: number): number | null => (/^\d{1,10}$/.test(s) && Number(s) <= max ? Number(s) : null);
const list = (s: string) => s.split(";").map((x) => x.trim()).filter(Boolean);
const same = (a: readonly unknown[], b: readonly unknown[]) => a.length === b.length && a.every((x, i) => x === b[i]);

type Table = { rows: { line: number; row: number; get: (c: string) => string }[]; ok: boolean };

type Fail = (file: FileKind, line: number, column: string, message: ImportMessage, values?: CsvError["values"]) => void;
/** What every part of the check shares: the current structure, the plan it fills and the errors it collects. */
type Check = { current: Current; plan: Plan; errors: CsvError[]; fail: Fail };
/** Roles by unit key + title: the current ones by id, and every one that exists once the files are applied. */
type RoleIndex = { roleRefs: Set<string>; curRoleRefById: Map<string, RoleRef> };

export function checkStructureCsv(files: StructureFiles, current: Current): CheckResult {
  const errors: CsvError[] = [];
  const plan: Plan = {
    units: [], roles: [], members: [], routes: [],
    same: { units: 0, roles: 0, members: 0, routes: 0 }, ignored: {}, rows: {},
  };
  const fail: Fail = (file, line, column, message, values) =>
    errors.push({ file, line, column, message, ...(values ? { values } : {}) });
  const c: Check = { current, plan, errors, fail };
  const tables = {
    units: readTable(c, files, "units"), roles: readTable(c, files, "roles"),
    members: readTable(c, files, "members"), routes: readTable(c, files, "routes"),
  };
  const unitKeys = checkUnits(c, tables.units);
  const roles = checkRoles(c, tables.roles, unitKeys);
  checkMembers(c, tables.members, roles);
  checkRoutes(c, tables.routes, roles);

  const order = (e: CsvError) => KINDS.indexOf(e.file);
  errors.sort((a, b) => order(a) - order(b) || a.line - b.line);
  return { ok: errors.length === 0, errors, plan };
}

function readTable({ plan, fail }: Check, files: StructureFiles, kind: FileKind): Table | null {
  const text = files[kind];
  if (text === undefined) return null;
  const p = parseCsv(text);
  plan.rows[kind] = p.rows.length;
  if (p.unterminated) fail(kind, p.lines.at(-1) ?? 1, "", "settingsImport.errQuote");
  const header = p.header.map((h) => h.toLowerCase());
  const missing = REQUIRED[kind].filter((c) => !header.includes(c));
  for (const c of missing) fail(kind, 1, c, "settingsImport.errColumnMissing", { column: c });
  const extra = p.header.filter((h) => h && !COLUMNS[kind].includes(h.toLowerCase()));
  if (extra.length) plan.ignored[kind] = extra;
  if (p.rows.length > MAX_ROWS) {
    fail(kind, 0, "", "settingsImport.errRows", { max: MAX_ROWS });
    return { rows: [], ok: false };
  }
  if (missing.length) return { rows: [], ok: false };
  return {
    ok: true,
    rows: p.rows.map((cells, i) => ({
      line: p.lines[i], row: i + 1,
      get: (c) => (cells[header.indexOf(c)] ?? "").trim(),
    })),
  };
}

/** Duplicate keys inside one file. */
function unique<T extends { line: number }>(
  { fail }: Check, kind: FileKind, column: string, rows: T[], id: (r: T) => string, show: (r: T) => string,
) {
  const seen = new Map<string, number>();
  for (const r of rows) {
    const k = id(r);
    const first = seen.get(k);
    if (first !== undefined) fail(kind, r.line, column, "settingsImport.errDuplicate", { key: show(r), a: first, b: r.line });
    else seen.set(k, r.line);
  }
}

/** Rows of which each may stand under another: units under a parent, roles under the one they report to. */
type Tree<T> = {
  rows: readonly T[];
  id: (row: T) => string;
  /** The id a row stands under, or null at the top. */
  above: (row: T) => string | null;
  /** The same for everything that exists once the files are applied, the rows included. */
  aboveNow: ReadonlyMap<string, string | null>;
};

/** Parents first, so the writer always knows the parent's id. A row that would end up above itself goes to `onLoop` and is left out. */
function parentsFirst<T>({ rows, id, above, aboveNow }: Tree<T>, onLoop: (row: T) => void): T[] {
  const loops = (row: T): boolean => {
    const seen = new Set<string>();
    for (let up = above(row); up && !seen.has(up); up = aboveNow.get(up) ?? null) {
      if (up === id(row)) return true;
      seen.add(up);
    }
    return false;
  };
  const done = new Set<string>();
  for (const row of rows) if (loops(row)) { done.add(id(row)); onLoop(row); }
  const byId = new Map(rows.map((row) => [id(row), row]));
  const placed: T[] = [];
  const place = (row: T) => {
    if (done.has(id(row))) return;
    done.add(id(row));
    const parent = byId.get(above(row) ?? "");
    if (parent) place(parent);
    placed.push(row);
  };
  rows.forEach(place);
  return placed;
}

/** The units file; returns every unit key that exists once it is applied. */
function checkUnits(c: Check, table: Table | null): Set<string> {
  const { current, plan, errors, fail } = c;
  const curUnitByKey = new Map(current.units.map((u) => [u.key, u]));
  const curUnitKeyById = new Map(current.units.map((u) => [u.id, u.key]));
  const unitKeys = new Set(curUnitByKey.keys());
  const parentOf = new Map<string, string | null>(current.units.map((u) => [u.key, u.parentId ? (curUnitKeyById.get(u.parentId) ?? null) : null]));
  if (table?.ok) {
    const rows = table.rows;
    for (const r of rows) unitKeys.add(r.get("key"));
    unique(c, "units", "key", rows, (r) => r.get("key"), (r) => r.get("key"));
    const valid: UnitPlan[] = [];
    for (const r of rows) {
      const key = r.get("key");
      const name = r.get("name");
      const kind = r.get("kind");
      const parent = r.get("parent_key");
      const hc = r.get("headcount");
      const before = errors.length;
      if (!UNIT_KEY.test(key)) fail("units", r.line, "key", "settingsImport.errKeyFormat", { value: key });
      if (name.length < 1 || name.length > 120) fail("units", r.line, "name", "settingsImport.errLength");
      if (!(UNIT_KINDS as readonly string[]).includes(kind)) fail("units", r.line, "kind", "settingsImport.errKind");
      const cur = curUnitByKey.get(key);
      const headcount = hc === "" ? (cur?.headcount ?? 0) : integer(hc, 1_000_000_000);
      if (headcount === null) fail("units", r.line, "headcount", "settingsImport.errNumber", { value: hc });
      if (parent && !unitKeys.has(parent)) fail("units", r.line, "parent_key", "settingsImport.errParentUnknown", { key: parent });
      if (errors.length > before || headcount === null) continue;
      parentOf.set(key, parent || null);
      valid.push({ op: cur ? "change" : "add", line: r.line, key, name, kind, headcount, parentKey: parent || null });
    }
    const tree: Tree<UnitPlan> = { rows: valid, id: (u) => u.key, above: (u) => u.parentKey, aboveNow: parentOf };
    for (const u of parentsFirst(tree, (x) => fail("units", x.line, "parent_key", "settingsImport.errUnitLoop"))) {
      const cur = curUnitByKey.get(u.key);
      const curParent = cur?.parentId ? (curUnitKeyById.get(cur.parentId) ?? null) : null;
      if (cur && cur.name === u.name && cur.kind === u.kind && cur.headcount === u.headcount && curParent === u.parentKey) plan.same.units++;
      else plan.units.push(u);
    }
  }
  return unitKeys;
}

type Row = Table["rows"][number];

/** The roles as they are now: by reference, who each reports to, and how many people hold each. */
function rolesNow(current: Current) {
  const unitById = new Map(current.units.map((u) => [u.id, u]));
  const byRef = new Map<string, Current["roles"][number]>();
  const refById = new Map<string, RoleRef>();
  for (const r of current.roles) {
    const u = unitById.get(r.orgUnitId);
    if (!u) continue;
    const ref = { unitKey: u.key, title: r.title };
    if (!byRef.has(roleId(ref))) byRef.set(roleId(ref), r);
    refById.set(r.id, ref);
  }
  const bossId = (r: Current["roles"][number]): string | null => {
    const boss = r.reportsToId ? refById.get(r.reportsToId) : undefined;
    return boss ? roleId(boss) : null;
  };
  const holdersOf = new Map<string, number>();
  for (const h of current.holders) holdersOf.set(h.roleId, (holdersOf.get(h.roleId) ?? 0) + 1);
  return { byRef, refById, bossId, holdersOf };
}
type RolesNow = ReturnType<typeof rolesNow>;

const refOf = (r: Row): RoleRef => ({ unitKey: r.get("unit_key"), title: r.get("title") });

/** The role a row reports to: both cells or none, and a role that exists. */
function bossOfRow({ fail }: Check, r: Row, roleRefs: ReadonlySet<string>): RoleRef | null {
  const unitKey = r.get("reports_to_unit_key"), title = r.get("reports_to_title");
  if (!unitKey !== !title) fail("roles", r.line, unitKey ? "reports_to_title" : "reports_to_unit_key", "settingsImport.errReportsPair");
  else if (unitKey && !roleRefs.has(roleId({ unitKey, title }))) {
    fail("roles", r.line, "reports_to_title", "settingsImport.errReportsUnknown", { value: `${unitKey} / ${title}` });
  }
  return unitKey ? { unitKey, title } : null;
}

/** A whole number from an optional cell: null when it is empty; anything else that is no number is reported. */
function optionalNumber({ fail }: Check, r: Row, cell: "seats" | "spend_limit_eur", max: number): number | null {
  const value = r.get(cell);
  if (value === "") return null;
  const n = integer(value, max);
  if (n === null) fail("roles", r.line, cell, "settingsImport.errNumber", { value });
  return n;
}

/** One row of the roles file, or null when something in it is wrong; everything that is, is reported. */
function rolePlan(c: Check, r: Row, now: RolesNow, unitKeys: ReadonlySet<string>, roleRefs: ReadonlySet<string>): RolePlan | null {
  const { errors, fail } = c;
  const before = errors.length;
  const ref = refOf(r);
  if (!unitKeys.has(ref.unitKey)) fail("roles", r.line, "unit_key", "settingsImport.errUnitUnknown", { key: ref.unitKey });
  if (ref.title.length < 1 || ref.title.length > 120) fail("roles", r.line, "title", "settingsImport.errLength");
  const reportsTo = bossOfRow(c, r, roleRefs);
  const seats = optionalNumber(c, r, "seats", 1000);
  const spendLimitEur = optionalNumber(c, r, "spend_limit_eur", 1_000_000_000);
  if (errors.length > before) return null;
  return { op: now.byRef.has(roleId(ref)) ? "change" : "add", line: r.line, ...ref, reportsTo, decides: list(r.get("decides")), spendLimitEur, seats };
}

/** True when the role is already as the row has it, with at least as many people in it. */
function roleUnchanged(now: RolesNow, p: RolePlan): boolean {
  const cur = now.byRef.get(roleId(p));
  return !!cur
    && now.bossId(cur) === (p.reportsTo ? roleId(p.reportsTo) : null)
    && cur.spendLimitEur === p.spendLimitEur && same(cur.decides, p.decides)
    && (p.seats === null || (now.holdersOf.get(cur.id) ?? 0) >= p.seats);
}

function checkRoles(c: Check, table: Table | null, unitKeys: Set<string>): RoleIndex {
  const { plan, fail } = c;
  const now = rolesNow(c.current);
  const roleRefs = new Set(now.byRef.keys());
  if (table?.ok) {
    const rows = table.rows;
    for (const r of rows) roleRefs.add(roleId(refOf(r)));
    unique(c, "roles", "title", rows, (r) => roleId(refOf(r)), (r) => `${r.get("unit_key")} / ${r.get("title")}`);
    const valid = rows.map((r) => rolePlan(c, r, now, unitKeys, roleRefs)).filter((p): p is RolePlan => p !== null);
    const above = (p: RolePlan) => (p.reportsTo ? roleId(p.reportsTo) : null);
    const aboveNow = new Map([...now.byRef].map(([id, r]) => [id, now.bossId(r)]));
    for (const p of valid) aboveNow.set(roleId(p), above(p));
    const tree: Tree<RolePlan> = { rows: valid, id: roleId, above, aboveNow };
    for (const p of parentsFirst(tree, (x) => fail("roles", x.line, "reports_to_title", "settingsImport.errReportsLoop"))) {
      if (roleUnchanged(now, p)) plan.same.roles++;
      else plan.roles.push(p);
    }
  }
  return { roleRefs, curRoleRefById: now.refById };
}

type MemberCells = Omit<MemberPlan, "op" | "line" | "locale"> & { lang: string };

/** One row of the members file. The email is compared in lower case; `seat` is null unless both of its cells are filled. */
function memberCells(r: Row): MemberCells {
  const unitKey = r.get("seat_unit_key"), title = r.get("seat_role_title");
  return {
    name: r.get("name"), email: r.get("email").toLowerCase(), role: r.get("app_role"), lang: r.get("language"), dept: r.get("department"),
    seat: unitKey && title ? { unitKey, title } : null,
  };
}

/** The seat of a row: both cells or none, a role that exists, and nobody who has left gets one. */
function checkSeat({ fail }: Check, r: Row, seat: RoleRef | null, cur: MemberRow | undefined, roleRefs: ReadonlySet<string>) {
  if (!seat) {
    const half = r.get("seat_unit_key") ? "seat_role_title" : r.get("seat_role_title") ? "seat_unit_key" : null;
    if (half) fail("members", r.line, half, "settingsImport.errSeatPair");
  } else if (!roleRefs.has(roleId(seat))) {
    fail("members", r.line, "seat_role_title", "settingsImport.errSeatUnknown", { value: `${seat.unitKey} / ${seat.title}` });
  } else if (cur && !cur.active) fail("members", r.line, "email", "settingsImport.errInactive");
}

/** True when nothing in the row is wrong; everything that is, is reported. */
function memberRowOk(c: Check, r: Row, m: MemberCells, cur: MemberRow | undefined, roleRefs: ReadonlySet<string>): boolean {
  const { errors, fail } = c;
  const before = errors.length;
  if (m.name.length < 1 || m.name.length > 120) fail("members", r.line, "name", "settingsImport.errLength");
  if (!isEmail(m.email) || m.email.length > 200) fail("members", r.line, "email", "settingsImport.errEmail", { value: r.get("email") });
  if (m.role !== "" && !["member", "leader", "manager"].includes(m.role)) fail("members", r.line, "app_role", "settingsImport.errAppRole");
  if (m.lang !== "" && !["de", "en"].includes(m.lang)) fail("members", r.line, "language", "settingsImport.errLanguage");
  if (m.dept.length > 120) fail("members", r.line, "department", "settingsImport.errLength");
  checkSeat(c, r, m.seat, cur, roleRefs);
  if (cur?.isStackAdmin && m.role !== "" && m.role !== cur.role) fail("members", r.line, "app_role", "settingsImport.errConsoleAdmin");
  return errors.length === before;
}

/** The seats each user holds now. */
function seatsNow(current: Current, curRoleRefById: ReadonlyMap<string, RoleRef>): Map<string, Set<string>> {
  const seatOfUser = new Map<string, Set<string>>();
  for (const h of current.holders) {
    const ref = curRoleRefById.get(h.roleId);
    if (h.userId && ref) seatOfUser.set(h.userId, (seatOfUser.get(h.userId) ?? new Set()).add(roleId(ref)));
  }
  return seatOfUser;
}

function checkMembers(c: Check, table: Table | null, { roleRefs, curRoleRefById }: RoleIndex) {
  const { current, plan, fail } = c;
  if (!table?.ok) return;
  const curByEmail = new Map(current.members.map((m) => [m.email.toLowerCase(), m]));
  const seatOfUser = seatsNow(current, curRoleRefById);
  unique(c, "members", "email", table.rows, (r) => r.get("email").toLowerCase(), (r) => r.get("email"));
  const demoted: number[] = [];
  let managers = current.members.filter((m) => m.active && m.role === "manager").length;
  for (const r of table.rows) {
    const m = memberCells(r);
    const cur = curByEmail.get(m.email);
    if (!memberRowOk(c, r, m, cur, roleRefs)) continue;
    const { name, email, dept, seat, lang } = m;
    const role = m.role || cur?.role || "member";
    const wasManager = Boolean(cur?.active && cur.role === "manager");
    const willManager = (cur ? cur.active : true) && role === "manager";
    managers += Number(willManager) - Number(wasManager);
    if (wasManager && !willManager) demoted.push(r.line);
    const hasSeat = !seat || (cur && seatOfUser.get(cur.id)?.has(roleId(seat)));
    const unchanged = cur && hasSeat && same([cur.name, cur.dept, cur.role, cur.locale ?? ""], [name, dept, role, lang]);
    if (unchanged) plan.same.members++;
    else plan.members.push({ op: cur ? "change" : "add", line: r.line, name, email, dept, role, locale: lang || null, seat });
  }
  // Never leave the company without a manager: nobody could open these settings again.
  if (managers < 1 && demoted.length) fail("members", demoted[0], "app_role", "settingsImport.errNoManager");
}

function checkRoutes(c: Check, table: Table | null, { roleRefs, curRoleRefById }: RoleIndex) {
  const { current, plan, errors, fail } = c;
  const curRouteByKey = new Map(current.rules.map((x) => [x.key, x]));
  if (table?.ok) {
    const rows = table.rows;
    unique(c, "routes", "key", rows, (r) => r.get("key"), (r) => r.get("key"));
    for (const r of rows) {
      const key = r.get("key");
      const keywords = list(r.get("keywords"));
      const owner = { unitKey: r.get("owner_unit_key"), title: r.get("owner_role_title") };
      const before = errors.length;
      if (!ROUTE_KEY.test(key)) fail("routes", r.line, "key", "settingsImport.errKeyFormat", { value: key });
      if (keywordsRule(keywords)) fail("routes", r.line, "keywords", "settingsImport.errKeywords");
      if (!roleRefs.has(roleId(owner))) {
        fail("routes", r.line, "owner_role_title", "settingsImport.errOwnerUnknown", { value: `${owner.unitKey} / ${owner.title}` });
      }
      if (errors.length > before) continue;
      const cur = curRouteByKey.get(key);
      const curOwner = cur && curRoleRefById.get(cur.ownerRoleId);
      if (cur && curOwner && roleId(curOwner) === roleId(owner) && same(cur.keywords, keywords)) plan.same.routes++;
      else plan.routes.push({ op: cur ? "change" : "add", line: r.line, key, keywords, owner });
    }
  }
}

/** The structure as the four files (comma separated, UTF-8). Never a login code, token, secret or personnel number. */
export function structureToCsv(k: Knowledge, members: readonly MemberRow[]): Record<FileKind, string> {
  const unitKey = new Map(k.units.map((u) => [u.id, u.key]));
  const roleRef = new Map(k.roles.map((r) => [r.id, { unitKey: unitKey.get(r.orgUnitId) ?? "", title: r.title }]));
  const seats = new Map<string, number>();
  for (const h of k.holders) seats.set(h.roleId, (seats.get(h.roleId) ?? 0) + 1);
  const seatOf = new Map<string, RoleRef>();
  for (const h of k.holders) {
    const ref = roleRef.get(h.roleId);
    if (h.userId && ref && !seatOf.has(h.userId)) seatOf.set(h.userId, ref);
  }
  return {
    units: writeCsv(COLUMNS.units, k.units.map((u) => [u.key, u.name, u.kind, (u.parentId && unitKey.get(u.parentId)) || "", String(u.headcount)])),
    roles: writeCsv(COLUMNS.roles, k.roles.map((r) => {
      const boss = r.reportsToId ? roleRef.get(r.reportsToId) : undefined;
      const spend = r.spendLimitEur === null ? "" : String(r.spendLimitEur);
      return [
        unitKey.get(r.orgUnitId) ?? "", r.title, boss?.unitKey ?? "", boss?.title ?? "", String(seats.get(r.id) ?? 0), spend, r.decides.join(";"),
      ];
    })),
    members: writeCsv(COLUMNS.members, members.filter((m) => m.active).map((m) => {
      const s = seatOf.get(m.id);
      return [m.name, m.email, m.dept, m.role, m.locale ?? "", s?.unitKey ?? "", s?.title ?? ""];
    })),
    routes: writeCsv(COLUMNS.routes, k.rules.map((x) => {
      const o = roleRef.get(x.ownerRoleId);
      return [x.key, x.keywords.join(";"), o?.unitKey ?? "", o?.title ?? ""];
    })),
  };
}
