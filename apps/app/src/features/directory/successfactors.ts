// SuccessFactors directory mapping. Pure: no network, no database. SAP's rows go in, one
// DirectoryPage comes out. The personnel number (personIdExternal) is an id for matching only: it appears in
// no message and no error here.
import type { DirectoryEntry, DirectoryGroup, DirectoryPage } from "@nextup/contracts/public";
import { isEmail } from "@/lib/utils/guards";

export type SfEntity = "User" | "EmpEmployment" | "EmpJob" | "FODepartment";

/** The only entities and fields NextUp ever asks SAP for. The one place they are written. */
export const SF_SELECT: Record<SfEntity, string[]> = {
  User: ["userId", "firstName", "lastName", "email", "lastModifiedDateTime"],
  EmpEmployment: ["personIdExternal", "userId", "startDate", "endDate", "lastModifiedDateTime"],
  EmpJob: ["userId", "startDate", "department", "jobTitle", "managerId", "lastModifiedDateTime"],
  FODepartment: ["externalCode", "name", "parent", "status", "lastModifiedDateTime"],
};

export type SapRows = {
  users: unknown[];
  employments: unknown[];
  jobs: unknown[];
  departments: unknown[];
  /** Employments of managers outside the rows above (a delta run), used only to resolve managerExternalId. */
  managerEmployments?: unknown[];
};

type Row = Record<string, unknown>;

/** The UTC date, yyyy-MM-dd. */
export function utcDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** `/Date(<ms>)/` and `/Date(<ms>+0000)/`; null when it is neither. */
export function parseSapDate(s: unknown): Date | null {
  if (typeof s !== "string") return null;
  const m = /^\/Date\((-?\d+)(?:[+-]\d{4})?\)\/$/.exec(s.trim());
  if (!m) return null;
  const d = new Date(Number(m[1]));
  return Number.isNaN(d.getTime()) ? null : d;
}

function dateOf(v: unknown): Date | null {
  const sap = parseSapDate(v);
  if (sap) return sap;
  if (typeof v !== "string" || !v.trim()) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

function text(v: unknown): string | null {
  if (typeof v === "number") return String(v);
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t ? t : null;
}

const asRow = (v: unknown): Row | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Row) : null);
const rowsOf = (list: unknown[] | undefined): Row[] => (list ?? []).map(asRow).filter((r): r is Row => r !== null);

/** The job in force on `today`: the latest startDate that is not after it. */
function currentJobs(jobs: Row[], today: string): Map<string, Row> {
  const best = new Map<string, { row: Row; start: number }>();
  for (const row of jobs) {
    const userId = text(row.userId);
    if (!userId) continue;
    const start = dateOf(row.startDate);
    if (start && utcDay(start) > today) continue;
    const t = start ? start.getTime() : Number.NEGATIVE_INFINITY;
    const have = best.get(userId);
    if (!have || t > have.start) best.set(userId, { row, start: t });
  }
  return new Map([...best].map(([k, v]) => [k, v.row]));
}

type Department = { name: string; active: boolean };

/** Every department by its code, and the active ones as groups; one without a code or a name is skipped. */
function readDepartments(rows: Row[]) {
  const departments = new Map<string, Department>();
  const groups: DirectoryGroup[] = [];
  let skipped = 0;
  for (const dep of rows) {
    const code = text(dep.externalCode);
    const name = text(dep.name)?.slice(0, 120);
    if (!code || !name) {
      skipped += 1;
      continue;
    }
    const active = text(dep.status) === "A";
    departments.set(code, { name, active });
    if (active) groups.push({ externalId: code, name, parentExternalId: text(dep.parent) });
  }
  return { departments, groups, skipped };
}

/** What `value` reads from each row, by user id; of two rows for one user the later counts. */
function byUserId<T>(rows: Row[], value: (row: Row) => T | null): Map<string, T> {
  const map = new Map<string, T>();
  for (const row of rows) {
    const userId = text(row.userId);
    const v = value(row);
    if (userId && v !== null) map.set(userId, v);
  }
  return map;
}

/** Name and email of a user; an address that is none is left out, and without a name the address stands in for it. */
function nameAndEmail(user: Row): { name: string | null; email: string | null } {
  const raw = text(user.email)?.toLowerCase();
  const email = raw && isEmail(raw) ? raw : null;
  return { name: [text(user.firstName), text(user.lastName)].filter(Boolean).join(" ") || email, email };
}

type Lookups = { users: Map<string, Row>; jobs: Map<string, Row>; departments: Map<string, Department>; personOf: Map<string, string>; today: string };

/** The job's part of an entry: department, title and manager. */
function jobPart(job: Row | undefined, userId: string, { departments, personOf }: Lookups) {
  if (!job) return { department: null, jobTitle: null, managerExternalId: null, groupExternalIds: [] };
  const code = text(job.department);
  const dep = code ? departments.get(code) : undefined;
  const manager = text(job.managerId);
  return {
    department: dep?.name ?? null,
    jobTitle: text(job.jobTitle),
    managerExternalId: manager && manager !== "NO_MANAGER" && manager !== userId ? (personOf.get(manager) ?? null) : null,
    groupExternalIds: code && dep?.active ? [code] : [],
  };
}

/** One employment as an entry; null when its person, user, name or end date cannot be read. */
function entryOf(e: Row, on: Lookups): DirectoryEntry | null {
  const person = text(e.personIdExternal);
  const userId = text(e.userId);
  const user = userId ? on.users.get(userId) : undefined;
  if (!person || !userId || !user) return null;
  const { name, email } = nameAndEmail(user);
  const end = dateOf(e.endDate);
  if (!name || (text(e.endDate) !== null && end === null)) return null;
  return {
    externalId: person, employeeId: person, displayName: name.slice(0, 120), email,
    ...jobPart(on.jobs.get(userId), userId, on),
    active: end === null || utcDay(end) >= on.today,
  };
}

export function toDirectoryPage(input: SapRows & { today: Date }): { page: DirectoryPage; skipped: number } {
  const today = utcDay(input.today);
  const { departments, groups, skipped: noDepartment } = readDepartments(rowsOf(input.departments));
  const employments = rowsOf(input.employments);
  const lookups: Lookups = {
    today, departments,
    users: byUserId(rowsOf(input.users), (u) => u),
    jobs: currentJobs(rowsOf(input.jobs), today),
    // The first row of a user counts, an employment before a manager's: read from the back, so it is written last.
    personOf: byUserId([...employments, ...rowsOf(input.managerEmployments)].reverse(), (e) => text(e.personIdExternal)),
  };
  let skipped = noDepartment;
  const entries = new Map<string, DirectoryEntry>();
  for (const e of employments) {
    const entry = entryOf(e, lookups);
    if (entry && !entries.has(entry.externalId)) entries.set(entry.externalId, entry);
    else skipped += 1;
  }
  return { page: { entries: [...entries.values()], groups, removedExternalIds: [], nextCursor: null }, skipped };
}

// ---- cursor ----

export type SfCursor = { watermark: string | null; fullDay: string | null };

export function parseCursor(s: string | null | undefined): SfCursor | null {
  if (!s) return null;
  try {
    const o = JSON.parse(s) as Record<string, unknown> | null;
    if (!o || o.v !== 1) return null;
    const watermark = typeof o.watermark === "string" && !Number.isNaN(Date.parse(o.watermark)) ? o.watermark : null;
    const fullDay = typeof o.fullDay === "string" && /^\d{4}-\d{2}-\d{2}$/.test(o.fullDay) ? o.fullDay : null;
    return { watermark, fullDay };
  } catch {
    return null;
  }
}

/** The first run of each UTC day is a full read; so is any run without a usable cursor. */
export function isFullRun(cursor: SfCursor | null, today: Date): boolean {
  return !cursor || !cursor.watermark || cursor.fullDay !== utcDay(today);
}

/** The cursor to store: the highest lastModifiedDateTime seen (never going back) and the day of the last full read. */
export function nextCursor(args: { previous: SfCursor | null; rows: SapRows; full: boolean; today: Date }): string {
  let max = args.previous?.watermark ? Date.parse(args.previous.watermark) : Number.NEGATIVE_INFINITY;
  for (const list of [args.rows.users, args.rows.employments, args.rows.jobs, args.rows.departments]) {
    for (const row of rowsOf(list)) {
      const d = dateOf(row.lastModifiedDateTime);
      if (d && d.getTime() > max) max = d.getTime();
    }
  }
  return JSON.stringify({
    v: 1,
    watermark: Number.isFinite(max) ? new Date(max).toISOString() : null,
    fullDay: args.full ? utcDay(args.today) : (args.previous?.fullDay ?? null),
  });
}
