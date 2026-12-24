// The forms of Settings -> Approvals, -> Routing and -> Rules, checked and turned into the config. Pure: no database,
// no clock, no randomness; the ids of new rules and councils and the working day of a date come in through `ParseEnv`. A refusal names the form
// field it is about (for the page to mark) and one message key; every bad value of the configuration says `approvals.permConfig`.
import type { Knowledge } from "@/features/knowledge";
import type { MessageKey } from "@/i18n";
import {
  APPROVAL_DAYS_RANGE, COST_EUR_MAX, COUNCIL_EVERY, REVIEW_DAYS_DEFAULT, REVIEW_DAYS_RANGE,
  type ApprovalConfig, type ApprovalRule, type Council, type ReviewMode,
} from "./types";
import { formTrimmed } from "@/lib/utils/form";

export type Checked<T> = { ok: true; value: T } | { ok: false; field: string; error: MessageKey };

const BAD: MessageKey = "approvals.permConfig";
const refuse = (field: string): { ok: false; field: string; error: MessageKey } => ({ ok: false, field, error: BAD });

const all = (form: FormData, key: string): string[] =>
  form.getAll(key).filter((v): v is string => typeof v === "string").map((v) => v.trim()).filter(Boolean);
const whole = (v: string): number | null => (/^\d{1,9}$/.test(v) ? Number(v) : null);
const ID = /^[A-Za-z0-9_-]{1,64}$/;

/** What a parse needs from outside: ids for new rows, the working day of an ISO date (null: not one of the calendar), and the config the form does not own. */
export type ParseEnv = { base: ApprovalConfig; newId: () => string; dayOfDate: (iso: string) => number | null };

/** The indexes n of the rows named `<prefix>.<n>.<field>` the form carries, in order. */
function rowsOf(form: FormData, prefix: string): number[] {
  const seen = new Set<number>();
  for (const key of form.keys()) {
    const m = key.startsWith(prefix + ".") ? /^\w+\.(\d{1,3})\./.exec(key) : null;
    if (m) seen.add(Number(m[1]));
  }
  return [...seen].sort((a, b) => a - b);
}

type Roles = readonly { id: string }[];
const known = (roles: Roles, id: string): boolean => roles.some((r) => r.id === id);

/** A number of days: the field left empty means `otherwise`; null when it is no whole number in the range. */
function daysIn(form: FormData, key: string, otherwise: number, [min, max]: readonly [number, number]): number | null {
  const text = formTrimmed(form, key);
  const days = text === "" ? otherwise : whole(text);
  return days !== null && days >= min && days <= max ? days : null;
}

/** The review: on or off, the role that reviews (needed when it is on), its days and its deputy. */
function parseReview(form: FormData, roles: Roles, base: ApprovalConfig["review"]): Checked<ApprovalConfig["review"]> {
  const on = formTrimmed(form, "reviewOn") === "on";
  const roleId = formTrimmed(form, "reviewRole") || null;
  if (roleId === null ? on : !known(roles, roleId)) return refuse("reviewRole");
  const deputyRoleId = formTrimmed(form, "reviewDeputy") || null;
  if (deputyRoleId !== null && !known(roles, deputyRoleId)) return refuse("reviewDeputy");
  const days = daysIn(form, "reviewDays", REVIEW_DAYS_DEFAULT, REVIEW_DAYS_RANGE);
  if (days === null) return refuse("reviewDays");
  return { ok: true, value: { ...base, on, roleId, days, deputyRoleId } };
}

/** One council row without its id. */
function parseCouncil(form: FormData, n: number, roles: Roles, env: ParseEnv): Checked<Omit<Council, "id">> {
  const f = (k: string) => `council.${n}.${k}`;
  const name = formTrimmed(form, f("name"));
  if (name === "" || name.length > 120) return refuse(f("name"));
  const secretaryRoleId = formTrimmed(form, f("secretary"));
  if (secretaryRoleId === "" || !known(roles, secretaryRoleId)) return refuse(f("secretary"));
  const memberRoleIds = [...new Set(all(form, f("members")))];
  if (!memberRoleIds.every((m) => known(roles, m))) return refuse(f("members"));
  const everyDays = whole(formTrimmed(form, f("every")));
  if (everyDays === null || everyDays < COUNCIL_EVERY[0] || everyDays > COUNCIL_EVERY[1]) return refuse(f("every"));
  const first = formTrimmed(form, f("first"));
  const firstDay = /^\d{4}-\d{2}-\d{2}$/.test(first) ? env.dayOfDate(first) : null;
  if (firstDay === null || firstDay < 1) return refuse(f("first"));
  return { ok: true, value: { name, memberRoleIds, secretaryRoleId, everyDays, firstDay } };
}

/** The councils, and the id each has by the id the form used for it: an old council keeps its own, a new one gets one. */
function parseCouncils(
  form: FormData, roles: Roles, councilsBefore: readonly Council[], env: ParseEnv,
): Checked<{ councils: Council[]; idOf: Map<string, string> }> {
  const councils: Council[] = [];
  const idOf = new Map<string, string>();
  const before = new Set(councilsBefore.map((c) => c.id));
  for (const n of rowsOf(form, "council")) {
    const council = parseCouncil(form, n, roles, env);
    if (!council.ok) return council;
    const given = formTrimmed(form, `council.${n}.id`);
    const id = before.has(given) && !idOf.has(given) ? given : env.newId();
    idOf.set(given, id);
    councils.push({ id, ...council.value });
  }
  return { ok: true, value: { councils, idOf } };
}

/** `role:<id>` or `council:<id>`; null when it names neither. */
function approverIn(picked: string, roles: Roles, idOf: ReadonlyMap<string, string>): Pick<ApprovalRule, "kind" | "councilId" | "roleId"> | null {
  const [, kind, ref] = /^([^:]*):([\s\S]+)$/.exec(picked) ?? [];
  if (kind === "role" && known(roles, ref)) return { kind: "role", roleId: ref };
  if (kind === "council" && idOf.has(ref)) return { kind: "council", councilId: idOf.get(ref) };
  return null;
}

function parseRules(form: FormData, roles: Roles, idOf: ReadonlyMap<string, string>, env: ParseEnv): Checked<ApprovalRule[]> {
  const rules: ApprovalRule[] = [];
  const used = new Set<string>();
  for (const n of rowsOf(form, "rule")) {
    const f = (k: string) => `rule.${n}.${k}`;
    const approver = approverIn(formTrimmed(form, f("approver")), roles, idOf);
    if (approver === null) return refuse(f("approver"));
    const routeKey = formTrimmed(form, f("route"));
    if (routeKey.length > 64) return refuse(f("route"));
    const minText = formTrimmed(form, f("minEur"));
    const minEur = minText === "" ? null : whole(minText);
    if (minText !== "" && (minEur === null || minEur > COST_EUR_MAX)) return refuse(f("minEur"));
    const given = formTrimmed(form, f("id"));
    const id = ID.test(given) && !used.has(given) ? given : env.newId();
    used.add(id);
    rules.push({ id, ...approver, routeKey: routeKey === "" ? null : routeKey, minEur });
  }
  return { ok: true, value: rules };
}

/**
 * The Approvals page: the review switch, role, days and deputy; the approval days; the rules; the councils. The per-route review modes, the
 * triage role and the fallback role are not on this form: they stay as `env.base` has them. A rule names its approver as `role:<id>` or
 * `council:<id>`; a council row carries a hidden `id` (an old one, or a temporary one of a row added in the browser, which gets a new id here).
 */
export function parseApprovalsForm(form: FormData, roles: Roles, councilsBefore: readonly Council[], env: ParseEnv): Checked<ApprovalConfig> {
  const review = parseReview(form, roles, env.base.review);
  if (!review.ok) return review;
  const approvalDays = daysIn(form, "approvalDays", env.base.approvalDays, APPROVAL_DAYS_RANGE);
  if (approvalDays === null) return refuse("approvalDays");
  const councils = parseCouncils(form, roles, councilsBefore, env); // before the rules: a rule may name one
  if (!councils.ok) return councils;
  const rules = parseRules(form, roles, councils.value.idOf, env);
  if (!rules.ok) return rules;
  return { ok: true, value: { ...env.base, review: review.value, approvalDays, rules: rules.value, councils: councils.value.councils } };
}

const MODES: readonly ReviewMode[] = ["company", "always", "never"];

/**
 * The Routing page: the triage role and one review mode per route (`review.<route key>`). 'company' is the default and is not stored; a route
 * the form does not name keeps it.
 */
export function parseRoutingReviewForm(
  form: FormData, routeKeys: readonly string[], roleIds: readonly string[],
): Checked<{ triageRoleId: string | null; routes: Record<string, ReviewMode> }> {
  const triage = formTrimmed(form, "triageRole");
  if (triage !== "" && !roleIds.includes(triage)) return refuse("triageRole");
  const routes: Record<string, ReviewMode> = {};
  for (const key of routeKeys) {
    const mode = formTrimmed(form, `review.${key}`) || "company";
    if (!MODES.includes(mode as ReviewMode)) return refuse(`review.${key}`);
    if (mode !== "company") routes[key] = mode as ReviewMode;
  }
  return { ok: true, value: { triageRoleId: triage === "" ? null : triage, routes } };
}

/** The Rules page: the fallback desk role; empty = none = the first manager role. */
export function parseFallbackRoleForm(form: FormData, roleIds: readonly string[]): Checked<string | null> {
  const role = formTrimmed(form, "fallbackRole");
  if (role !== "" && !roleIds.includes(role)) return refuse("fallbackRole");
  return { ok: true, value: role === "" ? null : role };
}

/** The first meeting day of a council on or after `today`: firstDay + k * everyDays. */
export function nextMeetingDay(c: Pick<Council, "firstDay" | "everyDays">, today: number): number {
  return today <= c.firstDay ? c.firstDay : c.firstDay + Math.ceil((today - c.firstDay) / c.everyDays) * c.everyDays;
}

/**
 * What the pages show when this copy of NextUp has no database (the sample company of features/settings/demo.ts): review on with the plant
 * manager, one council. Never saved.
 */
export const SAMPLE_APPROVAL_CONFIG: ApprovalConfig = {
  review: { on: true, roleId: "r-qa", days: 2, deputyRoleId: "r-plant", routes: { safety: "never" } },
  triageRoleId: null,
  fallbackRoleId: "r-plant",
  approvalDays: 5,
  rules: [{ id: "sample-rule", kind: "council", councilId: "sample-council", routeKey: null, minEur: 25000 }],
  councils: [{
    id: "sample-council", name: "Investment council", memberRoleIds: ["r-plant", "r-qa"], secretaryRoleId: "r-plant", everyDays: 10, firstDay: 400,
  }],
};

/** The roles of a company as a select lists them: the title and its unit. */
export function roleOptionsOf(k: Pick<Knowledge, "roles" | "units">): { id: string; label: string }[] {
  const unit = new Map(k.units.map((u) => [u.id, u.name]));
  return k.roles.map((r) => ({ id: r.id, label: `${r.title} · ${unit.get(r.orgUnitId) ?? "?"}` }));
}
