// SCIM user <-> directory entry (D11). Pure. Only the allow-listed attributes are ever read; every other
// attribute of a request is dropped here and never stored or logged.
import type { DirectoryEntry } from "@nextup/contracts/public";
import { ScimFailure } from "./errors";
import { isRecord, trimmedOrNull } from "@/lib/utils/guards";

export const SCIM_CORE_USER = "urn:ietf:params:scim:schemas:core:2.0:User";
export const SCIM_ENTERPRISE = "urn:ietf:params:scim:schemas:extension:enterprise:2.0:User";

export type ScimDoc = Record<string, unknown>;


/** Case-insensitive attribute lookup. */
export const docKey = (o: ScimDoc, name: string): unknown => {
  const k = Object.keys(o).find((x) => x.toLowerCase() === name.toLowerCase());
  return k === undefined ? undefined : o[k];
};

/** Entra sends "True" / "False"; some clients send real booleans. */
export function asBool(v: unknown): boolean | null {
  if (typeof v === "boolean") return v;
  if (typeof v === "string") {
    const s = v.trim().toLowerCase();
    if (s === "true") return true;
    if (s === "false") return false;
  }
  return null;
}

/** The work email, else the primary, else the first. */
export function workEmail(emails: unknown): string | null {
  if (!Array.isArray(emails)) return null;
  const list = emails.filter(isRecord).filter((e) => trimmedOrNull(e.value));
  const pick = list.find((e) => String(e.type ?? "").toLowerCase() === "work") ?? list.find((e) => asBool(e.primary) === true) ?? list[0];
  return pick ? trimmedOrNull(pick.value) : null;
}

export type ToEntryOptions = {
  /** manager.value is a SCIM id (our User.id): the subject of that user's SCIM link, or null when unknown. */
  managerSubject?: (scimId: string) => string | null;
  /** The subject to use instead of externalId / userName (a user that already has a link keeps its subject). */
  subject?: string;
};

/** The directory entry for a SCIM user, D11's allow-list only. Throws ScimFailure 400 when it has no userName. */
export function toDirectoryEntry(input: unknown, opts: ToEntryOptions = {}): DirectoryEntry {
  if (!isRecord(input)) throw new ScimFailure(400, "invalidSyntax", "The body is not a SCIM user.");
  const userName = trimmedOrNull(docKey(input, "userName"));
  if (!userName) throw new ScimFailure(400, "invalidValue", "userName is required.");
  const externalId = opts.subject ?? trimmedOrNull(docKey(input, "externalId")) ?? userName;
  const nameRaw = docKey(input, "name");
  const name = isRecord(nameRaw) ? nameRaw : {};
  const given = trimmedOrNull(docKey(name, "givenName"));
  const family = trimmedOrNull(docKey(name, "familyName"));
  const displayName =
    trimmedOrNull(docKey(input, "displayName")) ?? trimmedOrNull(docKey(name, "formatted")) ?? ([given, family].filter(Boolean).join(" ") || null) ?? userName;
  const email = workEmail(docKey(input, "emails")) ?? (userName.includes("@") ? userName : null);
  const extRaw = docKey(input, SCIM_ENTERPRISE);
  const ext = isRecord(extRaw) ? extRaw : {};
  const mgr = docKey(ext, "manager");
  const mgrId = isRecord(mgr) ? trimmedOrNull(docKey(mgr, "value")) : trimmedOrNull(mgr);
  const employeeNumber = docKey(ext, "employeeNumber");
  const active = asBool(docKey(input, "active"));
  return {
    externalId,
    displayName: displayName.slice(0, 120),
    email,
    department: trimmedOrNull(docKey(ext, "department")),
    jobTitle: trimmedOrNull(docKey(input, "title")),
    managerExternalId: mgrId ? (opts.managerSubject?.(mgrId) ?? null) : null,
    groupExternalIds: [],
    employeeId: typeof employeeNumber === "number" ? String(employeeNumber) : trimmedOrNull(employeeNumber),
    active: active ?? true,
  };
}

export type ScimUserRow = { id: string; email: string; name: string; active: boolean; line: string; dept: string; managerId: string | null };

/** What we return for a user. No personnel number, ever (D11). `link` is the SCIM link subject, if any. */
export function toScimUser(user: ScimUserRow, link: { subject: string } | null): ScimDoc {
  return {
    schemas: [SCIM_CORE_USER, SCIM_ENTERPRISE],
    id: user.id,
    ...(link ? { externalId: link.subject } : {}),
    userName: user.email,
    name: { formatted: user.name },
    displayName: user.name,
    emails: [{ value: user.email, type: "work", primary: true }],
    active: user.active,
    ...(user.line ? { title: user.line } : {}),
    [SCIM_ENTERPRISE]: {
      ...(user.dept ? { department: user.dept } : {}),
      ...(user.managerId ? { manager: { value: user.managerId } } : {}),
    },
    meta: { resourceType: "User" },
  };
}
