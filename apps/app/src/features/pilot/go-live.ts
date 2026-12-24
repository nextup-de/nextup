// The go-live checks. Pure: server/read-models/go-live.ts reads the rows into a GoLiveInput, this file
// decides. Lines give counts and the names of units, roles and routes, never of people.
// Dates in `values` are ISO strings; the page formats them.
import type { BrainState } from "@/features/ai/settings";
import type { MessageKey } from "@/i18n";
import type { SettingsSectionKey } from "@/features/settings/sections";
import { AGREEMENT_NAME, missingAgreements, type Agreements } from "./agreements";

const BACKUP_MAX_AGE_HOURS = 26;
const DIRECTORY_MAX_AGE_HOURS = 24;
/** A restore test counts for this many days: the backups are only as good as the last time somebody restored one. */
export const RESTORE_MAX_AGE_DAYS = 30;
/** Where the AI is switched on and the provider's agreement is dated: the console's assistant section, not a company setting. */
export const AI_CONSOLE_PATH = "/admin/assistant";
const HOUR = 3_600_000;

export type CheckKey =
  | "structure" | "routes" | "calendar" | "signIn" | "secondFactor" | "mail" | "ai" | "backups" | "support" | "agreements"
  | "notifications" | "directory" | "recipients" | "baseline" | "restore" | "findings" | "breakGlass";
export type CheckLevel = "needed" | "recommended";
/** What a check is asked for: Open, or the move to pilot (which also asks for every check Open asks for). */
export type CheckGate = "open" | "pilot";
type CheckState = "done" | "needs" | "unknown" | "unset";
export type LineValues = Record<string, string | number>;

export type GoLiveCheck = {
  key: CheckKey;
  level: CheckLevel;
  state: CheckState;
  line: MessageKey;
  values: LineValues;
  section: SettingsSectionKey | null;
  /** The console page that fixes it, when it is not a settings section (the console is the operator's, not the company's). */
  console?: string;
  /** Recommended for Open, but needed for the move to pilot. */
  pilot?: true;
};

export type GoLiveInput = {
  now: Date;
  /** Units by name, in tree order. */
  units: { name: string }[];
  /** Every role with how many holder rows it has. */
  roles: { title: string; holders: number }[];
  /** Every route: its key and whether its owner role has a holder with a user. */
  routes: { key: string; ownerHasUser: boolean }[];
  hasCalendar: boolean;
  /** Active people, and those with a login code or a Microsoft identity. */
  people: { active: number; canSignIn: number };
  microsoftOn: boolean;
  /** Active managers who have a login code, and those of them with a confirmed second factor. */
  managers: { withCode: number; withTotp: number };
  mail: "ok" | "notConfigured" | "unreachable";
  /** `brain`: the stack's brain, read only for the model on this stack (`local`); left out it counts as none. */
  ai: { choice: string; dpaSignedAt: Date | null; brain?: BrainState };
  backup: { at: Date; offbox: boolean } | null;
  supportOpenUntil: Date | null;
  notifications: boolean;
  directory: { on: boolean; lastRunAt: Date | null; lastOkAt: Date | null; lastError: string | null } | null;
  recipients: number;
  baseline: boolean;
  /** The agreements recorded on Go-live. */
  agreements: Agreements;
  /** The last restore test that passed, with how long it took; null when this stack records none. */
  restore: { at: Date; seconds: number } | null;
  /** The open findings of the test phase (TST); null when this stack records none (nothing records them on a stack yet: the line is information only). */
  findings: { open: number } | null;
  /** Until when the break-glass window is open; null when it is closed (a missing or unreadable file is closed). */
  breakGlassUntil: Date | null;
};

const K = (k: string): MessageKey => `settingsGoLive.${k}` as MessageKey;
const iso = (d: Date) => d.toISOString();
const names = (xs: string[]) => xs.join(", ");

function check(key: CheckKey, level: CheckLevel, state: CheckState, line: string, values: LineValues, section: SettingsSectionKey | null, console?: string): GoLiveCheck {
  return { key, level, state, line: K(line), values, section, ...(console ? { console } : {}) };
}

/** Every check, in the order the page shows them: what Open asks for, then what is recommended. */
export function goLiveChecks(i: GoLiveInput): GoLiveCheck[] {
  return [
    structureCheck(i), routesCheck(i), calendarCheck(i), signInCheck(i), secondFactorCheck(i), mailCheck(i), aiCheck(i),
    backupsCheck(i), supportCheck(i), restoreCheck(i), findingsCheck(i), breakGlassCheck(i), agreementsCheck(i),
    notificationsCheck(i), directoryCheck(i), recipientsCheck(i), baselineCheck(i),
  ];
}

function structureCheck(i: GoLiveInput): GoLiveCheck {
  const seatless = i.roles.filter((r) => r.holders < 1).map((r) => r.title);
  if (i.units.length < 1) return check("structure", "needed", "needs", "lineStructureNoUnits", {}, "org");
  if (seatless.length > 0) return check("structure", "needed", "needs", "lineStructureNeeds", { count: seatless.length, roles: names(seatless) }, "org");
  return check("structure", "needed", "done", "lineStructureDone", { count: i.units.length, units: i.units.length, roles: i.roles.length }, "org");
}

function routesCheck(i: GoLiveInput): GoLiveCheck {
  const orphan = i.routes.filter((r) => !r.ownerHasUser).map((r) => r.key);
  if (i.routes.length < 1) return check("routes", "needed", "needs", "lineRoutesNone", {}, "routing");
  if (orphan.length > 0) return check("routes", "needed", "needs", "lineRoutesNeeds", { count: orphan.length, routes: names(orphan) }, "routing");
  return check("routes", "needed", "done", "lineRoutesDone", { count: i.routes.length }, "routing");
}

function calendarCheck(i: GoLiveInput): GoLiveCheck {
  return i.hasCalendar
    ? check("calendar", "needed", "done", "lineCalendarDone", {}, "calendar")
    : check("calendar", "needed", "needs", "lineCalendarNeeds", {}, "calendar");
}

function signInCheck(i: GoLiveInput): GoLiveCheck {
  const count = { signedIn: i.people.canSignIn, total: i.people.active };
  if (i.microsoftOn) return check("signIn", "needed", "done", "lineSignInMicrosoft", count, "signIn");
  return i.people.canSignIn >= i.people.active
    ? check("signIn", "needed", "done", "lineSignInDone", count, "members")
    : check("signIn", "needed", "needs", "lineSignInNeeds", count, "members");
}

function secondFactorCheck(i: GoLiveInput): GoLiveCheck {
  const count = { done: i.managers.withTotp, total: i.managers.withCode };
  return i.managers.withTotp >= i.managers.withCode
    ? check("secondFactor", "needed", "done", "lineSecondFactorDone", count, "members")
    : check("secondFactor", "needed", "needs", "lineSecondFactorNeeds", count, "members");
}

function mailCheck(i: GoLiveInput): GoLiveCheck {
  if (i.mail === "ok") return check("mail", "needed", "done", "lineMailDone", {}, "notifications");
  if (i.mail === "notConfigured") return check("mail", "needed", "needs", "lineMailNeeds", {}, "notifications");
  return check("mail", "needed", "unknown", "lineMailUnknown", {}, "notifications");
}

function aiCheck({ ai }: GoLiveInput): GoLiveCheck {
  if (ai.choice === "local") return localAiCheck(ai.brain);
  const line = (state: CheckState, key: string, values: LineValues = {}) => check("ai", "needed", state, key, values, null, AI_CONSOLE_PATH);
  if (ai.choice === "off") return line("done", "lineAiOff");
  if (ai.choice === "mock") return line("needs", "lineAiNeedsMock");
  // The Claude API is for demo companies only (features/ai/gate.ts): a company going live must pick another.
  if (ai.choice === "anthropic") return line("needs", "lineAiNeedsEu");
  return ai.dpaSignedAt ? line("done", "lineAiDone", { date: iso(ai.dpaSignedAt) }) : line("needs", "lineAiNeedsAgreement");
}

/** The model on this stack: nothing leaves, so no agreement; it needs the stack's brain, answering. */
function localAiCheck(brain: BrainState | undefined): GoLiveCheck {
  if (brain === "ok") return check("ai", "needed", "done", "lineAiLocal", {}, null);
  if (brain === "down") return check("ai", "needed", "unknown", "lineAiLocalDown", {}, null);
  return check("ai", "needed", "needs", "lineAiLocalNoBrain", {}, null);
}

/** A time more than 5 minutes ahead of now cannot be trusted: unknown, like no file. */
const inFuture = (at: Date, now: Date) => at.getTime() - now.getTime() > 5 * 60_000;

function backupsCheck({ backup, now }: GoLiveInput): GoLiveCheck {
  if (!backup || inFuture(backup.at, now)) return check("backups", "needed", "unknown", "lineBackupsUnknown", {}, null);
  if (!backup.offbox) return check("backups", "needed", "needs", "lineBackupsNotOffbox", {}, null);
  const time = iso(backup.at);
  return now.getTime() - backup.at.getTime() > BACKUP_MAX_AGE_HOURS * HOUR
    ? check("backups", "needed", "needs", "lineBackupsNeeds", { time }, null)
    : check("backups", "needed", "done", "lineBackupsDone", { time }, null);
}

function supportCheck(i: GoLiveInput): GoLiveCheck {
  return i.supportOpenUntil
    ? check("support", "needed", "needs", "lineSupportNeeds", { time: iso(i.supportOpenUntil) }, "supportAccess")
    : check("support", "needed", "done", "lineSupportDone", {}, "supportAccess");
}

/** A restore test within the last 30 days (it was a line on the hand list). The seconds are shown with its time. */
function restoreCheck({ restore, now }: GoLiveInput): GoLiveCheck {
  if (!restore || inFuture(restore.at, now)) return check("restore", "needed", "unknown", "lineRestoreUnknown", {}, null);
  const time = iso(restore.at);
  return now.getTime() - restore.at.getTime() > RESTORE_MAX_AGE_DAYS * 24 * HOUR
    ? check("restore", "needed", "needs", "lineRestoreNeeds", { time, days: RESTORE_MAX_AGE_DAYS }, null)
    : check("restore", "needed", "done", "lineRestoreDone", { time, seconds: restore.seconds }, null);
}

/**
 * No open finding of the test phase. Where this stack records none the line says so and never blocks: it is recommended, and
 * only a recorded count makes it a check for live.
 */
function findingsCheck({ findings }: GoLiveInput): GoLiveCheck {
  if (!findings) return check("findings", "recommended", "unset", "lineFindingsUnknown", {}, null);
  return findings.open > 0
    ? check("findings", "needed", "needs", "lineFindingsNeeds", { count: findings.open }, null)
    : check("findings", "needed", "done", "lineFindingsDone", {}, null);
}

/** The operator's emergency window is closed (it was "leftover access" on the hand list). */
function breakGlassCheck({ breakGlassUntil, now }: GoLiveInput): GoLiveCheck {
  return breakGlassUntil && breakGlassUntil.getTime() > now.getTime()
    ? check("breakGlass", "needed", "needs", "lineBreakGlassNeeds", { time: iso(breakGlassUntil) }, null)
    : check("breakGlass", "needed", "done", "lineBreakGlassDone", {}, null);
}

/** Signed outside the software, recorded on Go-live. The AI counts as on unless it is off. */
function agreementsCheck(i: GoLiveInput): GoLiveCheck {
  const missing = missingAgreements(i.agreements, i.ai.choice !== "off");
  if (missing.length === 0) return check("agreements", "needed", "done", "lineAgreementsDone", {}, "goLive");
  const agreementKeys = missing.map((k) => AGREEMENT_NAME[k]).join(",");
  return check("agreements", "needed", "needs", "lineAgreementsNeeds", { count: missing.length, agreementKeys }, "goLive");
}

/** Reminders and the digest carry the promise and the deputy hand-over, so the pilot needs them. */
function notificationsCheck(i: GoLiveInput): GoLiveCheck {
  const recommended = i.notifications
    ? check("notifications", "recommended", "done", "lineNotificationsDone", {}, "notifications")
    : check("notifications", "recommended", "needs", "lineNotificationsNeeds", {}, "notifications");
  return { ...recommended, pilot: true };
}

function directoryCheck({ directory, now }: GoLiveInput): GoLiveCheck {
  if (!directory || (!directory.on && !directory.lastRunAt)) return check("directory", "recommended", "unset", "lineDirectoryUnset", {}, null);
  const { lastOkAt, lastError } = directory;
  const fresh = lastOkAt !== null && now.getTime() - lastOkAt.getTime() < DIRECTORY_MAX_AGE_HOURS * HOUR;
  return fresh && !lastError
    ? check("directory", "recommended", "done", "lineDirectoryDone", { time: iso(lastOkAt) }, null)
    : check("directory", "recommended", "needs", "lineDirectoryNeeds", {}, null);
}

function recipientsCheck(i: GoLiveInput): GoLiveCheck {
  return i.recipients > 0
    ? check("recipients", "recommended", "done", "lineRecipientsDone", { count: i.recipients }, "pilotReport")
    : check("recipients", "recommended", "needs", "lineRecipientsNeeds", {}, "pilotReport");
}

function baselineCheck(i: GoLiveInput): GoLiveCheck {
  return i.baseline
    ? check("baseline", "recommended", "done", "lineBaselineDone", {}, "pilotReport")
    : check("baseline", "recommended", "unset", "lineBaselineUnset", {}, "pilotReport");
}

/** The level a check has for a gate: a pilot check is needed for the move to pilot, recommended for Open. */
export function levelAt(c: GoLiveCheck, gate: CheckGate): CheckLevel {
  return gate === "pilot" && c.pilot ? "needed" : c.level;
}

/** Needed checks (for this gate) that are not done. `needs` and `unknown` both block. */
export function blockers(checks: readonly GoLiveCheck[], gate: CheckGate = "open"): GoLiveCheck[] {
  return checks.filter((c) => levelAt(c, gate) === "needed" && c.state !== "done");
}
