// The one walk from a case, an idea or a project to the events that decide it. lib/db/events.ts loadLogAround reads with
// it on the shared client, lib/db/case-lock.ts withCaseLock inside its transaction.
//
// The reducer changes only an event's own target, with one exception: a yes on a case opens or joins the project it
// names, and so does a provisional yes (the draft that waits for approval; without a name its project is p_<event id>,
// features/cases/handlers/approvals.ts). So the projects come along: the ones named, and the ones the seed links a case
// here to, with the events on them, every yes and provisional yes that names them, and so their other source cases, so a
// join is reduced in the order it happened. Links are followed until nothing new turns up.
import type { Prisma } from "@prisma/client";
import type { CaseEventType } from "@/features/cases/events";
import { projectIdOf, type EventRow } from "@/features/cases/persist";
import type { Seed } from "@/features/company/types";
import type { getDb } from "./client";
import type { Tx } from "./integrations";

/** The columns of an event the reducer needs. */
export const EVENT_SELECT = {
  id: true, seq: true, day: true, ts: true, type: true, actor: true, actorUserId: true, targetId: true, payload: true, source: true,
} as const;

/** Every round follows one more link; a real chain is two or three long. */
const MAX_ROUNDS = 8;
export const YES_TYPES = ["case.decided", "case.provisional"];

/** The project an event's yes opens or joins; null when it is no yes or names none. */
export function yesProject(r: Pick<EventRow, "id" | "type" | "payload">): string | null {
  if (!YES_TYPES.includes(r.type)) return null;
  return projectIdOf(r.payload) || (r.type === "case.provisional" ? `p_${r.id}` : null);
}

/**
 * The project a yes names, for reading what a case brings along. Only a yes counts: a projectId on any other event is what
 * somebody sent, and following it would hand out the events of a project or a case they may not open.
 */
export const namedProject = (r: Pick<EventRow, "type" | "payload">): string | null => (YES_TYPES.includes(r.type) ? projectIdOf(r.payload) : null);

/** The yes and provisional yes that open or join project `p`. */
const yesFor = (p: string): Prisma.CaseEventWhereInput[] => [
  { type: { in: YES_TYPES }, payload: { path: ["projectId"], equals: p } },
  ...(p.startsWith("p_") ? [{ type: "case.provisional", id: p.slice(2) }] : []),
];

/** From here on the yes of each project is looked up in one list: a condition for each would cost more to write and to plan than to answer. */
const MANY = 40;

/** The yes and provisional yes that open or join any of these projects. */
async function yesForAll(db: Tx | ReturnType<typeof getDb>, companyId: string, projects: readonly string[]): Promise<Prisma.CaseEventWhereInput[]> {
  if (projects.length < MANY) return projects.flatMap(yesFor);
  // The expression of the index CaseEvent_yes_projectId_idx, as in the condition above.
  const named = await db.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "CaseEvent" WHERE "companyId" = ${companyId} AND "type" IN ('case.decided', 'case.provisional')
      AND ("payload" #> '{projectId}'::text[]) = ANY(${projects.map((p) => JSON.stringify(p))}::text[]::jsonb[])`;
  const opened = projects.flatMap((p) => (p.startsWith("p_") ? [p.slice(2)] : []));
  return [{ id: { in: named.map((r) => r.id) } }, { type: "case.provisional", id: { in: opened } }];
}

/** The part of the seed that links cases to projects. */
export type WalkSeed = Pick<Seed, "projects"> & Partial<Pick<Seed, "cases">>;

/** The projects of the seed with the cases they came from: the ones it lists, and the ones a yes in a case's seed history names. */
export const seedLinks = (seed: WalkSeed): { id: string; sources: string[] }[] => [
  ...(seed.projects ?? []).map((p) => ({ id: p.id, sources: p.sources ?? [] })),
  ...(seed.cases ?? []).flatMap((c) => (c.seedEvents ?? []).flatMap((e) => {
    const id = YES_TYPES.includes(e.type) ? projectIdOf(e.payload) : null;
    return id ? [{ id, sources: [c.id] }] : [];
  })),
];

/**
 * The events that decide these targets, plus every event with no target, in log order. The whole log when the chain does not end.
 * `unread`: types the caller does without.
 */
export async function walkLog(
  db: Tx | ReturnType<typeof getDb>, companyId: string, seed: WalkSeed, targets: readonly (string | null | undefined)[],
  unread: readonly CaseEventType[] = [],
): Promise<EventRow[]> {
  const read = unread.length > 0 ? { companyId, type: { notIn: [...unread] } } : { companyId };
  const ids = new Set(targets.filter((t): t is string => typeof t === "string" && t.length > 0));
  // A target may be a project: the yes that opened it names it, so look every target up as one (a case id names none).
  const projects = new Set(ids);
  const links = seedLinks(seed);
  const doneIds = new Set<string>();
  const doneProjects = new Set<string>();
  const rows = new Map<string, EventRow>();

  for (let round = 0; round < MAX_ROUNDS; round++) {
    for (const p of links) if (ids.has(p.id) || p.sources.some((s) => ids.has(s))) projects.add(p.id);
    for (const p of projects) ids.add(p);
    const newIds = [...ids].filter((id) => !doneIds.has(id));
    const newProjects = [...projects].filter((p) => !doneProjects.has(p));
    if (round > 0 && newIds.length === 0 && newProjects.length === 0) return [...rows.values()].sort((a, b) => a.seq - b.seq);
    newIds.forEach((id) => doneIds.add(id));
    newProjects.forEach((p) => doneProjects.add(p));

    const yes = await yesForAll(db, companyId, newProjects); // sequential: each round follows what the last one found
    const found: EventRow[] = await db.caseEvent.findMany({
      where: {
        ...read,
        OR: [
          ...(newIds.length > 0 ? [{ targetId: { in: newIds } }] : []),
          ...(round === 0 ? [{ targetId: null }] : []),
          ...yes,
        ],
      },
      select: EVENT_SELECT,
    });
    for (const r of found) {
      rows.set(r.id, r);
      if (r.targetId !== null) ids.add(r.targetId); // a source case of a project here
      const p = yesProject(r);
      if (p !== null) projects.add(p);
    }
  }
  // A chain longer than any the product makes. The whole log is slower but never wrong.
  return db.caseEvent.findMany({ where: read, orderBy: { seq: "asc" }, select: EVENT_SELECT });
}
