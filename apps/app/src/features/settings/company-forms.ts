// Parsing and checking the company, rules and calendar forms of /settings. Pure: form
// fields in, the values the stores take out, or the message key of the first thing wrong. The
// server actions call these; nothing here touches the database or React.
import { postAsOf } from "@/features/ideas/posting";
import { calendarSpec, REGIONS, type CalendarSpec, type Region } from "@/features/clock";
import { loopRules, OVERLOAD_AT_DEFAULT, type LoopRules, type RewardKind } from "@/features/loop/rules";
import { HOUR_COST_MAX, DEFAULT_RULES, ESCALATION_DAYS_MAX, PROJECT_START_DAYS_MAX, rulesFromRows, type CompanyRules } from "@/features/knowledge/rules";
import type { MessageKey } from "@/i18n";

/** The raw form: a field is one string, or a list of strings (checkboxes). */
export type FormFields = Record<string, string | string[] | undefined>;
export type Parsed<T> = { ok: true; value: T } | { ok: false; error: MessageKey; field: string };

export type CompanyForm = {
  name: string;
  mark: string;
  profile: { vision: string; mission: string; principles: string[]; businessModel: string; complianceRules: string };
};
export type RulesForm = { rules: CompanyRules; loop: LoopRules };

const fail = (field: string, error: MessageKey): { ok: false; error: MessageKey; field: string } => ({ ok: false, error, field });

const text = (f: FormFields, k: string): string => {
  const v = f[k];
  return (Array.isArray(v) ? (v[0] ?? "") : (v ?? "")).trim();
};
const list = (f: FormFields, k: string): string[] => {
  const v = f[k];
  return Array.isArray(v) ? v : v === undefined ? [] : [v];
};

/** A checkbox: present means on. */
const on = (f: FormFields, k: string): boolean => f[k] !== undefined;

/** A whole number from a field, or null when it is empty or not one. */
function whole(s: string): number | null {
  return /^-?\d+$/.test(s) ? Number(s) : null;
}
function wholeIn(s: string, min: number, max: number): number | null {
  const n = whole(s);
  return n !== null && n >= min && n <= max ? n : null;
}

const NAME_MAX = 120;
const MARK_MAX = 8;
export const LONG_MAX = 2000;
export const COMPLIANCE_MAX = 4000;
export const PRINCIPLES_MAX = 12;
export const PRINCIPLE_MAX = 200;

export function parseCompanyForm(f: FormFields): Parsed<CompanyForm> {
  const name = text(f, "name");
  if (name.length < 1 || name.length > NAME_MAX) return fail("name", "settingsCompany.errName");
  const mark = text(f, "mark");
  if (mark.length > MARK_MAX) return fail("mark", "settingsCompany.errMark");
  const vision = text(f, "vision");
  const mission = text(f, "mission");
  const businessModel = text(f, "businessModel");
  if (vision.length > LONG_MAX) return fail("vision", "settingsCompany.errLong");
  if (mission.length > LONG_MAX) return fail("mission", "settingsCompany.errLong");
  if (businessModel.length > LONG_MAX) return fail("businessModel", "settingsCompany.errLong");
  const complianceRules = text(f, "complianceRules");
  if (complianceRules.length > COMPLIANCE_MAX) return fail("complianceRules", "settingsCompany.errCompliance");
  const principles = text(f, "principles").split("\n").map((l) => l.trim()).filter(Boolean);
  if (principles.length > PRINCIPLES_MAX || principles.some((p) => p.length > PRINCIPLE_MAX)) return fail("principles", "settingsCompany.errPrinciples");
  return { ok: true, value: { name, mark, profile: { vision, mission, principles, businessModel, complianceRules } } };
}

const OVERLOAD_FIELDS = [["triage", "overloadTriage"], ["up", "overloadUp"], ["overflow", "overloadOverflow"], ["late", "overloadLate"]] as const;

/**
 * The overload thresholds of the four fields (rule overload_at). All four empty stores no rule, so the default
 * applies; a single empty one takes its default. Whether the numbers are valid is the rule parser's call (rulesFromRows), so the form never
 * accepts what the parser would ignore.
 */
function overloadAtOfForm(f: FormFields): CompanyRules["overloadAt"] | undefined | null {
  const raw = OVERLOAD_FIELDS.map(([, field]) => text(f, field));
  if (raw.every((v) => v === "")) return undefined;
  const value: Record<string, number> = {};
  for (const [i, [key]] of OVERLOAD_FIELDS.entries()) {
    const n = raw[i] === "" ? OVERLOAD_AT_DEFAULT[key] : whole(raw[i]!);
    if (n === null) return null;
    value[key] = n;
  }
  return rulesFromRows([{ key: "overload_at", value }]).overloadAt ?? null;
}

/** The working days a blocked step may stand, or undefined for an empty field and null for one the rule parser would ignore. */
function blockedDaysOfForm(raw: string): number | undefined | null {
  if (raw === "") return undefined;
  const n = whole(raw);
  return n === null ? null : (rulesFromRows([{ key: "blocked_days", value: { days: n } }]).blockedDays ?? null);
}

type OptionalWhole = "escalationDays" | "projectStartDays" | "noReasonMin" | "appealDays" | "questionDays" | "hourCostEur";
type WholeField = { field: OptionalWhole; min: number; max: number; error: MessageKey };

const OPTIONAL_DAYS: readonly WholeField[] = [
  // 0 switches the second level off.
  { field: "escalationDays", min: 0, max: ESCALATION_DAYS_MAX, error: "settingsCompany.errEscalationDays" },
  // Working days a project draft has to start.
  { field: "projectStartDays", min: 1, max: PROJECT_START_DAYS_MAX, error: "settingsCompany.errProjectStartDays" },
  // The reasoned no: the shortest reason, the days to ask for a second look and the days a question waits.
  { field: "noReasonMin", min: 20, max: 400, error: "settingsCompany.errNoReasonMin" },
  { field: "appealDays", min: 1, max: 60, error: "settingsCompany.errAppealDays" },
  { field: "questionDays", min: 2, max: 30, error: "settingsCompany.errQuestionDays" },
];
/** What an hour of work costs (one value for the company): empty means hours stay hours on the Dashboard. */
const HOUR_COST: WholeField = { field: "hourCostEur", min: 1, max: HOUR_COST_MAX, error: "settingsCompany.errHourCost" };

/** The rules whose field may stay empty: an empty one stores no rule, so the default applies. */
function optionalWholes(f: FormFields, fields: readonly WholeField[]): Parsed<Partial<Record<OptionalWhole, number>>> {
  const value: Partial<Record<OptionalWhole, number>> = {};
  for (const { field, min, max, error } of fields) {
    const raw = text(f, field);
    if (raw === "") continue;
    const n = wholeIn(raw, min, max);
    if (n === null) return fail(field, error);
    value[field] = n;
  }
  return { ok: true, value };
}

/** The overload thresholds and the blocked-step days: an empty field stores no rule, so the default applies. */
function deskLimitsOfForm(f: FormFields): Parsed<Pick<CompanyRules, "overloadAt" | "blockedDays">> {
  const overloadAt = overloadAtOfForm(f);
  if (overloadAt === null) return fail("overloadAt", "settingsCompany.errOverloadAt");
  const blockedDays = blockedDaysOfForm(text(f, "blockedDays"));
  if (blockedDays === null) return fail("blockedDays", "settingsCompany.errBlockedDays");
  return { ok: true, value: { ...(overloadAt === undefined ? {} : { overloadAt }), ...(blockedDays === undefined ? {} : { blockedDays }) } };
}

/** The spend rule: an empty limit means no rule; a limit needs its sentence. */
function spendOfForm(f: FormFields): Parsed<CompanyRules["spend"]> {
  const limit = text(f, "spendLimitEur");
  if (limit === "") return { ok: true, value: null };
  const limitEur = wholeIn(limit, 0, 10_000_000);
  if (limitEur === null) return fail("spendLimitEur", "settingsCompany.errSpendLimit");
  const spendText = text(f, "spendText");
  if (spendText.length < 1 || spendText.length > 200) return fail("spendText", "settingsCompany.errSpendText");
  return { ok: true, value: { limitEur, text: spendText } };
}

/** The days, in days after the project is done, on which a result is measured: one to four of them. */
function measureDaysOfForm(f: FormFields): number[] | null {
  const days = text(f, "measureDays").split(/[\s,;]+/).filter(Boolean).map((s) => wholeIn(s, 1, 730));
  const good = days.filter((n) => n !== null);
  return days.length >= 1 && days.length <= 4 && good.length === days.length ? good : null;
}

const REWARD_KINDS: readonly RewardKind[] = ["none", "thanks", "fixed", "share"];

function rewardOfForm(f: FormFields): Parsed<LoopRules["reward"]> {
  const kind = text(f, "rewardRule") as RewardKind;
  if (!REWARD_KINDS.includes(kind)) return fail("rewardRule", "settingsCompany.errReward");
  const reward: LoopRules["reward"] = { kind, amount: null, sharePct: null, capEur: null };
  if (kind === "fixed") {
    reward.amount = wholeIn(text(f, "rewardAmountEur"), 0, 10_000_000);
    if (reward.amount === null) return fail("rewardAmountEur", "settingsCompany.errRewardAmount");
  }
  if (kind === "share") {
    reward.sharePct = wholeIn(text(f, "rewardSharePct"), 0, 100);
    if (reward.sharePct === null) return fail("rewardSharePct", "settingsCompany.errRewardShare");
    const cap = text(f, "rewardCapEur");
    reward.capEur = cap === "" ? null : wholeIn(cap, 0, 10_000_000);
    if (cap !== "" && reward.capEur === null) return fail("rewardCapEur", "settingsCompany.errRewardCap");
  }
  return { ok: true, value: reward };
}

function loopOfForm(f: FormFields): Parsed<LoopRules> {
  const discussEveryDays = wholeIn(text(f, "discussEveryDays"), 1, 30);
  if (discussEveryDays === null) return fail("discussEveryDays", "settingsCompany.errCheckIn");
  const discussMaxRounds = wholeIn(text(f, "discussMaxRounds"), 1, 10);
  if (discussMaxRounds === null) return fail("discussMaxRounds", "settingsCompany.errRounds");
  const fastLaneEur = wholeIn(text(f, "fastLaneEur"), 0, 10_000_000);
  if (fastLaneEur === null) return fail("fastLaneEur", "settingsCompany.errFastLane");
  const measureDays = measureDaysOfForm(f);
  if (measureDays === null) return fail("measureDays", "settingsCompany.errMeasureDays");
  const tolerancePct = wholeIn(text(f, "tolerancePct"), 0, 50);
  if (tolerancePct === null) return fail("tolerancePct", "settingsCompany.errTolerance");
  const reward = rewardOfForm(f);
  if (!reward.ok) return reward;
  return { ok: true, value: loopRules({ discussEveryDays, discussMaxRounds, fastLaneEur, measureDays, tolerancePct, reward: reward.value }) };
}

/** Read from the top of the page to the bottom: the first field that is wrong is the one named. */
export function parseRulesForm(f: FormFields): Parsed<RulesForm> {
  const promiseDays = wholeIn(text(f, "promiseDays"), 1, 60);
  if (promiseDays === null) return fail("promiseDays", "settingsCompany.errPromiseDays");
  const outcomeDays = wholeIn(text(f, "outcomeDays"), 1, 365);
  if (outcomeDays === null) return fail("outcomeDays", "settingsCompany.errOutcomeDays");
  const days = optionalWholes(f, OPTIONAL_DAYS);
  if (!days.ok) return days;
  const desk = deskLimitsOfForm(f);
  if (!desk.ok) return desk;
  const hourCost = optionalWholes(f, [HOUR_COST]);
  if (!hourCost.ok) return hourCost;
  const spend = spendOfForm(f);
  if (!spend.ok) return spend;
  const loop = loopOfForm(f);
  if (!loop.ok) return loop;
  const rules: CompanyRules = {
    ...DEFAULT_RULES, promiseDays, outcomeDays, spend: spend.value,
    deadlineHandover: on(f, "deadlineHandover"), ...days.value, ...desk.value, ...hourCost.value,
    // Who a member's raise is preselected as; anything but "name" keeps the handle.
    postAs: postAsOf(text(f, "postAs")),
    steps: { discussion: on(f, "stepDiscussion"), projects: on(f, "stepProjects"), measure: on(f, "stepMeasure"), recognition: on(f, "stepRecognition") },
  };
  return { ok: true, value: { rules, loop: loop.value } };
}

/** A real calendar date written yyyy-mm-dd. */
function isIsoDate(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
}

function dates(raw: string): string[] | null {
  const parts = raw.split(/[\s,;]+/).filter(Boolean);
  return parts.every(isIsoDate) ? parts : null;
}

export function parseCalendarForm(f: FormFields): Parsed<CalendarSpec> {
  const region = text(f, "region");
  if (!(REGIONS as readonly string[]).includes(region)) return fail("region", "settingsCompany.errRegion");
  const workdays = list(f, "workdays").map((s) => wholeIn(s.trim(), 1, 7));
  if (workdays.some((n) => n === null)) return fail("workdays", "settingsCompany.errWorkday");
  if (workdays.length < 1) return fail("workdays", "settingsCompany.errNoWorkday");
  const extraHolidays = dates(text(f, "extraHolidays"));
  if (!extraHolidays) return fail("extraHolidays", "settingsCompany.errDate");
  const extraWorkdays = dates(text(f, "extraWorkdays"));
  if (!extraWorkdays) return fail("extraWorkdays", "settingsCompany.errDate");
  return { ok: true, value: calendarSpec({ region: region as Region, workdays, extraHolidays, extraWorkdays }) };
}
