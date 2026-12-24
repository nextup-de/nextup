// The server's side of a picked audience: names become ids, because the rule matches ids only, and a
// browser never chooses the ids itself. Also which cases and projects stay inside the app.
import type { EventPayload } from "@/features/cases/events";
import { userByLabel } from "@/features/company/by-label";
import { getDb } from "@/lib/db/client";
import { seedLinks, yesProject, YES_TYPES, type WalkSeed } from "@/lib/db/log-walk";
import { byId, readAll } from "@/lib/db/paged";

/**
 * case.raised with visibility "custom": seenByUserIds and seenByUnitIds from the names in seenBy, whatever the
 * browser sent as ids. A name that matches nobody, or two people, is dropped: the case gets narrower, never wider.
 */
export async function stampAudience(companyId: string, type: string, payload: EventPayload): Promise<EventPayload> {
  if (type !== "case.raised" || payload.visibility !== "custom") return payload;
  const db = getDb();
  const [users, units] = await Promise.all([
    readAll((page) => db.user.findMany({ where: { companyId, active: true }, orderBy: { id: "asc" }, select: { id: true, name: true, handle: true }, ...page }), byId),
    // small table: one company's units
    db.orgUnit.findMany({ where: { companyId }, select: { id: true, name: true } }),
  ]);
  const labels = Array.isArray(payload.seenBy) ? payload.seenBy : [];
  const unitOf = new Map(units.map((u) => [u.name, u.id]));
  const seenByUnitIds = [...new Set(labels.flatMap((l) => { const id = unitOf.get(l); return id ? [id] : []; }))];
  const seenByUserIds = [...new Set(labels.flatMap((l) => { const id = unitOf.has(l) ? null : userByLabel(users, l); return id ? [id] : []; }))];
  return { ...payload, seenByUserIds, seenByUnitIds };
}

const CLOSED = ["private", "custom"];

/**
 * The ids of the cases whose raiser chose who sees them, and of the projects they became or joined: by a yes, by a yes that waits
 * for approval (its project is there from then on, named or not), or in the company's seed.
 */
export async function closedTargets(companyId: string): Promise<Set<string>> {
  const db = getDb();
  // Read as it is stored: only ids are looked at, and a company without content has none.
  const { seedJson } = await db.company.findUniqueOrThrow({ where: { id: companyId }, select: { seedJson: true } });
  const seed = (seedJson ?? {}) as WalkSeed;
  const raised = await readAll((page) => db.caseEvent.findMany({
    where: { companyId, type: "case.raised", OR: CLOSED.map((v) => ({ payload: { path: ["visibility"], equals: v } })) },
    orderBy: { seq: "asc" },
    select: { id: true, targetId: true },
    ...page,
  }), byId);
  const inSeed = (seed.cases ?? []).filter((c) => (c.seedEvents ?? []).some((e) => e.type === "case.raised" && CLOSED.includes(e.payload?.visibility ?? "")));
  const cases = new Set([...raised.flatMap((r) => (r.targetId ? [r.targetId] : [])), ...inSeed.map((c) => c.id)]);
  if (cases.size === 0) return cases;
  const yeses = await readAll((page) => db.caseEvent.findMany({
    where: { companyId, type: { in: YES_TYPES }, targetId: { in: [...cases] } },
    orderBy: { seq: "asc" },
    select: { id: true, type: true, payload: true },
    ...page,
  }), byId);
  const joined = yeses.flatMap((r) => yesProject(r) ?? []);
  const linked = seedLinks(seed).filter((p) => p.sources.some((id) => cases.has(id))).map((p) => p.id);
  return new Set([...cases, ...joined, ...linked]);
}
