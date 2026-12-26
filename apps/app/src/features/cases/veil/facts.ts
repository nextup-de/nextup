// What the log and the seed say about who stands where under which label: the ground veil/out.ts and veil/back.ts decide on. Pure.
import type { Seed } from "@/features/company/types";
import type { CaseEvent, SeedEvent } from "../events";
import { underHandle } from "../stamp";

/** Makes the id of a person in one scope (an idea or a project). Only the server can. */
export type IdFor = (scope: string, userId: string) => string;
export type VeilSeed = Pick<Seed, "cases" | "ideas" | "projects" | "personas">;
export type Fields = Record<string, unknown>;

export const text = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);
export const fields = (v: unknown): Fields => (v !== null && typeof v === "object" ? (v as Fields) : {});

/** Which field holds a label, and which beside it the person's user id. An id without a label beside it is judged by where it stands. */
export const PAIRS = [["lead", "leadUserId"], ["to", "toUserId"], ["name", "userId"], ["owner", "ownerUserId"], ["from", "fromUserId"]] as const;

const WITH = "with:";
/** The other person of a private line (`withUserId`) or of the mark how far somebody read one (`chat`); null: neither. */
export function otherOf(pl: Fields): string | null {
  const chat = text(pl.chat);
  return text(pl.withUserId) ?? (chat?.startsWith(WITH) ? chat.slice(WITH.length) : null);
}
/** Puts another id in the same place. */
export const setOther = (pl: Fields, id: string): void => {
  if (pl.withUserId !== undefined) pl.withUserId = id;
  else pl.chat = WITH + id;
};

export type Facts = {
  /** idea or project → the people there under a handle, with it; and the people there by name. */
  hidden: Map<string, Map<string, string>>; named: Map<string, Set<string>>;
  /** idea → who raised it under a handle. */
  raiser: Map<string, string>;
  /** project → its source ideas, oldest first; and the way back. */
  sources: Map<string, string[]>; projectOf: Map<string, string>;
  /** a step before the yes → whom it asks, and whether by name. */
  asked: Map<string, { userId: string; byName: boolean }>;
  /** "idea|writer|reader" of a private line under a handle: an answer to it is an answer to the handle. */
  wrote: Set<string>;
  /** project → who was invited to be its sponsor; the projects whose lead waits for the sponsor's help; the comments that gave it. */
  sponsors: Map<string, Set<string>>; helpOpen: Set<string>; helped: Set<string>;
};

/** Every label with an id beside it in a payload: its fields, the invited, the person a step waits on. */
export function pairsOf(payload: Fields): [label: string, userId: string][] {
  const waiting = fields(payload.waitingOn);
  const { invited: labels, invitedUserIds: ids } = payload;
  const lined = Array.isArray(labels) && Array.isArray(ids) && labels.length === ids.length;
  const all: [unknown, unknown][] = [
    ...PAIRS.map(([label, id]): [unknown, unknown] => [payload[label], payload[id]]), [waiting.name, waiting.userId],
    ...(lined ? ids.map((id, i): [unknown, unknown] => [labels[i], id]) : []),
  ];
  return all.flatMap(([label, id]): [string, string][] => (text(label) !== null && text(id) !== null ? [[label as string, id as string]] : []));
}

export const seedEvent = (e: SeedEvent, target: string): CaseEvent => ({ id: "", ts: 0, ...e, target: e.target ?? target, payload: e.payload ?? {} });
const seedEvents = (seed: VeilSeed): CaseEvent[] =>
  [...seed.cases, ...seed.ideas, ...(seed.projects ?? [])].flatMap((row) => (row.seedEvents ?? []).map((e) => seedEvent(e, row.id)));

const stands = (f: Facts, scope: string, label: string, userId: string): void => {
  if (underHandle(label)) f.hidden.set(scope, (f.hidden.get(scope) ?? new Map<string, string>()).set(userId, label));
  else f.named.set(scope, (f.named.get(scope) ?? new Set<string>()).add(userId));
};
const joins = (f: Facts, caseId: string, projectId: string): void => {
  const have = f.sources.get(projectId) ?? [];
  f.sources.set(projectId, have.includes(caseId) ? have : [...have, caseId]);
  f.projectOf.set(caseId, projectId);
};
const raises = (f: Facts, caseId: string, label: string, userId: string | null | undefined): void => {
  if (!userId || !underHandle(label)) return;
  f.raiser.set(caseId, userId);
  stands(f, caseId, label, userId);
};

/** An invitation names its person by id only: the page takes the name from the org chart. */
function invited(f: Facts, project: string, userId: string, role: string | undefined): void {
  stands(f, project, "", userId);
  if (role === "sponsor") f.sponsors.set(project, (f.sponsors.get(project) ?? new Set<string>()).add(userId));
}

/** A yes opens or joins a project and names its lead on the idea. */
function yes(f: Facts, e: CaseEvent, scope: string): void {
  const { projectId, lead, leadUserId, approvals } = e.payload;
  for (const a of approvals ?? []) if (a.userId) stands(f, scope, "", a.userId); // an approver is named by their seat
  const project = projectId ?? (e.type === "case.provisional" ? `p_${e.id}` : null);
  if (project === null) return;
  joins(f, scope, project);
  if (lead && leadUserId) stands(f, project, lead, leadUserId);
}

/** A private line, or a comment on a project whose lead waits for the sponsor's help. */
function said(f: Facts, e: CaseEvent, scope: string, me: string | null): void {
  if (me === null) return;
  if (e.type === "case.commented" && e.payload.withUserId && underHandle(e.actor)) f.wrote.add([scope, me, e.payload.withUserId].join("|"));
  if (e.type === "project.commented" && f.sponsors.get(scope)?.has(me) && f.helpOpen.delete(scope)) f.helped.add(e.id);
}

function read(f: Facts, e: CaseEvent): void {
  const scope = e.target ?? "", pl = e.payload, me = e.actorUserId ?? null;
  if (me !== null && underHandle(e.actor)) stands(f, scope, e.actor, me);
  for (const [label, id] of pairsOf(pl)) stands(f, scope, label, id);
  switch (e.type) {
    case "case.raised": return raises(f, scope, e.actor, me);
    case "case.decided": case "case.provisional": return yes(f, e, scope);
    case "case.step.added": if (pl.toUserId) f.asked.set(e.id, { userId: pl.toUserId, byName: !underHandle(pl.to ?? "") }); return;
    case "project.invited": if (pl.userId) invited(f, scope, pl.userId, pl.role); return;
    case "project.help.asked": f.helpOpen.add(scope); return;
    default: said(f, e, scope, me);
  }
}

export function factsOf(events: readonly CaseEvent[], seed: VeilSeed): Facts {
  const f: Facts = {
    hidden: new Map(), named: new Map(), raiser: new Map(), sources: new Map(), projectOf: new Map(), asked: new Map(), wrote: new Set(),
    sponsors: new Map(), helpOpen: new Set(), helped: new Set(),
  };
  for (const c of seed.cases) raises(f, c.id, c.from, c.fromUserId);
  for (const p of seed.projects ?? []) {
    for (const id of p.sources) joins(f, id, p.id);
    if (p.leadUserId) stands(f, p.id, p.lead, p.leadUserId);
    const labels = p.members ?? [], ids = p.memberUserIds ?? [];
    if (ids.length === labels.length) ids.forEach((id, i) => stands(f, p.id, labels[i], id));
  }
  for (const e of [...seedEvents(seed), ...events]) read(f, e);
  return f;
}

/** The scope a person's id is made for: the idea they raised when `target` is its project, else the target itself. */
export const scopeFor = (f: Facts, target: string, userId: string): string =>
  f.sources.get(target)?.find((id) => f.raiser.get(id) === userId) ?? target;

/** Is this id, with no label beside it, that of somebody the target knows only under a handle? */
export const hiddenAt = (f: Facts, target: string, userId: string): boolean =>
  f.raiser.get(target) === userId || (f.hidden.get(target)?.has(userId) === true && f.named.get(target)?.has(userId) !== true);

/**
 * Did the writer of a private line write to the handle? The server stores it with the line (`withHandle`). A line from before 26 Dec 2026 says
 * nothing: then it went to the handle when that person raised the idea under it, or had written to the writer under it.
 */
export function toHandle(f: Facts, e: CaseEvent, other: string): boolean {
  const target = e.target ?? "";
  return e.payload.withHandle ?? (f.raiser.get(target) === other || f.wrote.has([target, other, e.actorUserId ?? ""].join("|")));
}

/**
 * Did `other` last write to this person by name on this idea? Then the answer goes out by name too: under the handle it would tell the other
 * one whose handle it is.
 */
export function answersByName(events: readonly CaseEvent[], seed: VeilSeed, target: string, me: string, other: string): boolean {
  const line = events.findLast((e) => e.type === "case.commented" && e.target === target && e.actorUserId === other && e.payload.withUserId === me);
  return line !== undefined && !toHandle(factsOf(events, seed), line, me);
}
