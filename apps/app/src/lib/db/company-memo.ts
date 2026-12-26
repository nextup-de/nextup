// A short-lived, per-process memory for the reads every page of a company repeats: its structure, seats,
// people links, rules, calendar and tenant row. About thirty queries of a page's thirty-odd are these;
// the rest (the viewer's events, the session check, the page's own reads) are never kept here.
//
// Off unless COMPANY_CACHE_MS is a positive number of milliseconds (the stack sets it; tests and `npm run dev` do
// not), so nothing that reads after a write in a test or in development can see an old value. When on:
//   - a write through this process's client to a table these reads come from (KEPT_FROM) forgets what is kept of that
//     company at once, and again when its transaction is committed (client.ts), so the process that changed something
//     sees it on its next read. A write to any other table (the event log, the outbox, a lease, a cursor, a token's
//     last use) changes nothing kept, so it forgets nothing;
//   - a read that comes from a table outside KEPT_FROM is never kept, so a table missing there costs time, not a stale answer;
//   - another process (a second replica, a script) is seen within COMPANY_CACHE_MS. That is the longest a changed
//     seat can still open a case it lost on a replica that did not take the write. Sessions are never cached.
import { AsyncLocalStorage } from "node:async_hooks";

/** The tables the kept reads come from. Structure, people, rules and settings: what decides who may do and open what is all here. */
export const KEPT_FROM: ReadonlySet<string> = new Set([
  "Company", "CompanyConfig", "CompanyRule", "CompanyCalendar", "OrgUnit", "OrgRole", "OrgRoleHolder", "RoutingRule", "Goal", "User", "Pseudonym",
]);

/** `company`: whose read it is; null while that is not known, and then every company's write forgets it. */
type Entry = { at: number; value: Promise<unknown>; company: string | null };

type Loading = AsyncLocalStorage<{ drop: () => void }>;

// On globalThis, as the client is (client.ts): Next may load this file more than once in a process.
const g = globalThis as unknown as { __nextupMemo?: Map<string, Entry>; __nextupMemoLoading?: Loading };
const store = (): Map<string, Entry> => (g.__nextupMemo ??= new Map());

/** The time to keep a read, in ms; 0 = do not keep. Read on each call, so a test can switch it. */
export function memoMs(env: Record<string, string | undefined> = process.env): number {
  const raw = env.COMPANY_CACHE_MS;
  const n = raw !== undefined && /^\s*\d+\s*$/.test(raw) ? Number(raw) : 0;
  return Number.isSafeInteger(n) ? n : 0;
}

/** The kept read that is being loaded, so the client can tell it which tables it reads (readsTable). */
const loading: Loading = (g.__nextupMemoLoading ??= new AsyncLocalStorage());

/**
 * The value for `kind` and `companyId` if one is younger than the TTL, else `load()`; concurrent callers share one load. A failed
 * load is not kept.
 */
export function memo<T>(kind: string, companyId: string, load: () => Promise<T>): Promise<T> {
  return keep(`${kind}:${companyId}`, companyId, load);
}

/** The same for a read that starts from the slug: `load` names the company as soon as it knows it. */
export function memoBySlug<T>(kind: string, slug: string, load: (isOf: (companyId: string) => void) => Promise<T>): Promise<T> {
  return keep(`${kind}:${slug}`, null, load);
}

function keep<T>(k: string, company: string | null, load: (isOf: (companyId: string) => void) => Promise<T>): Promise<T> {
  const ttl = memoMs();
  if (ttl === 0) return load(() => undefined);
  const map = store();
  const now = Date.now();
  const hit = map.get(k);
  if (hit && now - hit.at < ttl) return hit.value as Promise<T>;
  if (map.size > 5000) map.clear();
  const outer = loading.getStore();
  // The value is set right below, before anything can read the entry.
  const entry: Entry = { at: now, value: Promise.resolve(), company };
  const drop = () => {
    if (map.get(k) === entry) map.delete(k);
    outer?.drop();
  };
  map.set(k, entry);
  const value = loading.run({ drop }, () => load((id) => { entry.company = id; }));
  entry.value = value;
  value.catch(() => {
    if (map.get(k) === entry) map.delete(k);
  });
  return value;
}

/** The client read `table`: when a kept read asked for it and its writes would not forget it, that read is not kept. */
export function readsTable(table: string): void {
  if (!KEPT_FROM.has(table)) loading.getStore()?.drop();
}

/** Forget what is kept of this company, or everything (null: the write did not say whose it was). Called after this process wrote. */
export function forgetMemo(companyId: string | null = null): void {
  const map = store();
  if (companyId === null) return map.clear();
  for (const [k, e] of map) if (e.company === null || e.company === companyId) map.delete(k);
}
